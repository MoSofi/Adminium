// SPDX-License-Identifier: MIT
/**
 * AN ERASED PERSON ON A SUPPORT DESK. The erase empties their customer row
 * and its copies (`privacy/erase-rows.ts`); a desk keeps more of them than
 * any copy names, so this step, run after it, reaches the rest on every desk
 * of an app in scope. Their tickets are those of an erased customer row, or
 * those written from one of their addresses. On them:
 *
 *  - a subject the customer wrote (any ticket staff did not make) and the
 *    first words read as the marker ("[Removed at the customer's request]");
 *    the name and the address are emptied as the copies are;
 *  - the customer's messages read as the marker, their full text goes, and
 *    the files that came with them go with their bytes;
 *  - staff's and the system's messages, the notes and the chat lines of staff
 *    keep their words without the person's name (the full name, the first
 *    name as a word, each address of theirs: "Erased person"). No rule finds a
 *    name in every form free text writes it, so the preview counts the notes
 *    as for a person to check; a note's files keep their bytes and lose the
 *    name from their file names;
 *  - the facts another service sent with a request it opened through the
 *    trusted door (its account, plan and deployments: `desk/trusted.ts`) are
 *    a note of theirs, and read as the marker, as their own words do, and
 *    the digest of their request's words on its first history line goes;
 *  - the visitor's chat lines read as the marker;
 *  - a rating keeps its score and loses its comment.
 *
 * Their words are followed by whose they are (`person.ts`): a mail of theirs
 * let in on somebody else's ticket, as a message or a note (with its files),
 * and a chat of theirs added to one, go as their own do, and the address
 * kept beside them goes too; somebody else's words on their ticket are that
 * person's, and only lose this one's name. A note that quotes their address
 * (a held mail let in before notes kept the sender) loses it wherever it is.
 * A file goes only when its stored file is bound to the desk's own row: a
 * file id an app's row names is never trusted alone.
 *
 * Wherever their address is, on anyone's ticket: a Cc row of it goes, and so
 * does every held mail from it (an allowed sender's row too, so an
 * always-allow goes with the address). Their second addresses go; the main
 * one is emptied as the customer row is. Codes, dates, states, topics and
 * clocks stay: a desk's figures are no one's.
 *
 * Written as the system, past the desk's own gate, as the rest of the erase.
 */
import { auditEntityKeyPart, filesRepo } from '@adminium/meta';
import { sql } from 'kysely';

import type { Row } from '../crud/mask.js';
import { blankValue, columnFacts, type ErasedRole } from '../privacy/erase-values.js';
import { DESK_OPEN_STATES } from './customer-list.js';
import { textOf, type DeskTableName } from './door-rows.js';
import { createDeskPersonFinder, type DeskPerson, type DeskPersonDeps, type DeskPersonInput, type DeskPersonRow, type DeskPlace } from './person.js';
import { eventData } from './trusted.js';
import { again } from '../privacy/again.js';

/** One row the erase found, as it was before it was emptied. */
export type DeskEraseFound = DeskPersonRow;
export type DeskEraseInput = DeskPersonInput;

/** What the preview counts as going or replaced, by the key the desk's screens read. */
export const DESK_ERASE_ITEMS = ['addresses', 'files', 'subjects', 'customerMessages', 'chatLines', 'cc', 'held', 'ratingComments', 'noteFiles'] as const;
export type DeskEraseItem = (typeof DESK_ERASE_ITEMS)[number];

/** The desk's part of an erase preview. */
export interface DeskErasePart {
  /** Their tickets, merged ones left out: the codes and dates stay. */
  tickets: number;
  /** Staff's and the system's messages on them: the name is taken out. */
  agentReplies: number;
  /** The notes on them, for a person to check by hand. */
  notesToCheck: number;
  /** The codes of those still open (New, Open, Waiting, On hold). */
  openTickets: string[];
  items: Record<DeskEraseItem, number>;
  /** Their mail read from a connected mailbox, by its address: the erase changes no copy there. */
  mailboxCopies: { mailbox: string; count: number }[];
}

export interface DeskErasePreview {
  /** Null when no desk is in scope. */
  desk: DeskErasePart | null;
  /** Each item that goes, by the table it lives in. */
  goes: { connectionId: string; table: string; label: DeskEraseItem; count: number }[];
}

export interface DeskEraseDone {
  /** Null when no desk is in scope; else `desk-tickets`, `desk-subjects`, `desk-customer-messages` and the rest. */
  counts: Record<string, number> | null;
  /** The stored files of their messages, whose rows are gone: the caller deletes them with their bytes. */
  fileIds: string[];
  /** Every ticket of theirs it wrote, those found by an address the search did not know too: their links end with the rest. */
  tickets: { connectionId: string; table: string; key: string }[];
}

export interface DeskErasure {
  preview(input: DeskEraseInput): Promise<DeskErasePreview>;
  erase(input: DeskEraseInput): Promise<DeskEraseDone>;
}

export interface DeskErasureDeps extends DeskPersonDeps {
  /** Whether mail is read from a connected mailbox, whose copies an erase leaves. */
  mailConnected?: (() => Promise<boolean>) | undefined;
  erasedName(): Promise<string>;
  marker(): Promise<string>;
}

const COUNT_KEYS: Record<DeskEraseItem | 'tickets' | 'agentReplies' | 'notes', string> = {
  tickets: 'desk-tickets',
  agentReplies: 'desk-agent-replies',
  notes: 'desk-notes',
  addresses: 'desk-addresses',
  files: 'desk-files',
  subjects: 'desk-subjects',
  customerMessages: 'desk-customer-messages',
  chatLines: 'desk-chat-lines',
  cc: 'desk-cc',
  held: 'desk-held',
  ratingComments: 'desk-rating-comments',
  noteFiles: 'desk-note-files',
};
/** Where each item lives, for the preview's `goes`. */
const ITEM_TABLE: Record<DeskEraseItem, DeskTableName> = {
  addresses: 'emails',
  files: 'files',
  subjects: 'tickets',
  customerMessages: 'messages',
  chatLines: 'chatLines',
  cc: 'people',
  held: 'held',
  ratingComments: 'ratings',
  noteFiles: 'noteFiles',
};

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A text with the person taken out: each address, the full name, then the
 * first name as a word (never inside another word), whatever the case.
 */
export function withoutPerson(text: string, person: { names: readonly string[]; addresses: readonly string[] }, erasedName: string): string {
  let out = text;
  const whole = (word: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegExp(word)}(?![\\p{L}\\p{N}_])`, 'giu');
  for (const address of person.addresses) if (address !== '') out = out.replace(new RegExp(escapeRegExp(address), 'gi'), erasedName);
  const names = [...new Set(person.names.map((name) => name.trim()).filter((name) => name.length > 0))];
  for (const name of names.filter((one) => /\s/.test(one))) out = out.replace(whole(name), erasedName);
  for (const name of names) {
    const first = name.split(/\s+/)[0]!;
    // A single letter is no name to look for, and the erased name is never taken for one.
    if (first.length < 2 || erasedName.toLowerCase().split(/\s+/).includes(first.toLowerCase())) continue;
    out = out.replace(whole(first), erasedName);
  }
  return out;
}

/** Rows of a desk table whose text column holds one of these addresses anywhere in it (any case). */
async function quoting(place: DeskPlace, name: DeskTableName, column: string, addresses: readonly string[]): Promise<Row[]> {
  const id = place.table(name);
  if (id === null || addresses.length === 0 || !place.rows.has(name, column)) return [];
  const { db } = place.target;
  const found = new Map<string, Row>();
  for (const address of addresses) {
    const like = `%${address.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const escape = place.target.dialect === 'mysql' ? sql`` : sql` escape '\\'`;
    const rows = (await db
      .selectFrom(id as never)
      .selectAll()
      .where(sql<boolean>`lower(${db.dynamic.ref(column)}) like ${like}${escape}` as never)
      .execute()) as Row[];
    for (const row of rows) found.set(String(row['id']), row);
  }
  return [...found.values()];
}

export function createDeskErasure(deps: DeskErasureDeps): DeskErasure {
  const finder = createDeskPersonFinder(deps);
  const { rowsIn, byAddress, wordsOf } = finder;
  const find = (input: DeskEraseInput): Promise<DeskPerson[]> => finder.find(input);
  const stored = filesRepo(deps.meta);

  /** The stored file a desk row names, when it is bound to that very row of that table: else none to touch. */
  async function boundFile(place: DeskPlace, name: 'files' | 'noteFiles', row: Row): Promise<string | null> {
    const fileId = textOf(row['file_id']);
    const table = place.table(name);
    if (fileId === null || table === null) return null;
    const file = await stored.findById(fileId);
    if (file === null) return null;
    const bound = file.entityConnectionId === place.target.connectionId && file.entityTable === auditEntityKeyPart(table) && file.entityId === auditEntityKeyPart(String(row['id']));
    return bound ? fileId : null;
  }

  /** What one desk would lose, read; written as well when `write` is given. */
  async function step(found: DeskPerson, write: { erasedName: string; marker: string } | null): Promise<{ counts: Record<keyof typeof COUNT_KEYS, number>; openTickets: string[]; mailboxCopies: Map<string, number>; fileIds: string[] }> {
    const { place, tickets, person } = found;
    // Each row is written on its own: one the database gave up in a race with somebody's save is written again.
    const rows: typeof place.rows = {
      ...place.rows,
      update: (name, id, given) => again(() => place.rows.update(name, id, given)),
      remove: (name, equal) => again(() => place.rows.remove(name, equal)),
    };
    const ticketIds = tickets.map((row) => String(row['id']));
    const counts = Object.fromEntries(Object.keys(COUNT_KEYS).map((key) => [key, 0])) as Record<keyof typeof COUNT_KEYS, number>;
    const strip = (value: unknown): string | null => {
      const text = textOf(value);
      return text === null || write === null ? text : withoutPerson(text, person, write.erasedName);
    };
    const changed = (value: unknown): boolean => {
      const text = textOf(value);
      return text !== null && withoutPerson(text, person, '\u0000') !== text;
    };

    // The tickets themselves.
    counts.tickets = tickets.filter((row) => textOf(row['merged_into']) === null).length;
    const openTickets = tickets
      .filter((row) => textOf(row['merged_into']) === null && (DESK_OPEN_STATES as readonly string[]).includes(String(row['state'])))
      .map((row) => textOf(row['code']) ?? String(row['id']));
    const theirSubject = (row: Row): boolean => textOf(row['source']) !== 'staff' && textOf(row['subject']) !== null;
    counts.subjects = tickets.filter(theirSubject).length;
    if (write !== null) {
      const of = rows.table('tickets');
      for (const row of tickets) {
        const values: Row = {};
        if (rows.has('tickets', 'subject') && textOf(row['subject']) !== null) values['subject'] = theirSubject(row) ? write.marker : strip(row['subject']);
        if (rows.has('tickets', 'body') && textOf(row['body']) !== null) values['body'] = write.marker;
        for (const [column, role] of [['name', 'name'], ['email', 'email']] as const) {
          const facts = columnFacts(of, column);
          if (facts === null || textOf(row[column]) === null) continue;
          const blank = blankValue(facts, role satisfies ErasedRole, place.target.dialect, write.erasedName, row[column]);
          if ('value' in blank) values[column] = blank.value;
        }
        await rows.update('tickets', String(row['id']), values);
      }
    }

    // Their messages, and staff's: theirs on their tickets and wherever else a mail of theirs was let in; another sender's on theirs stays that sender's.
    const fileIds: string[] = [];
    const mailboxCopies = new Map<string, number>();
    const said = await wordsOf(found, 'messages');
    const theirs = [...said.own.filter((row) => row['side'] === 'customer'), ...said.elsewhere];
    const staffs = [...said.own.filter((row) => row['side'] !== 'customer'), ...said.others];
    counts.customerMessages = theirs.length;
    counts.agentReplies = said.own.filter((row) => row['side'] !== 'customer').length;
    const files = await rowsIn(
      place,
      'files',
      'message_id',
      theirs.map((row) => String(row['id'])),
    );
    counts.files = files.length;
    if (deps.mailConnected !== undefined && theirs.some((row) => row['source'] === 'email') && (await deps.mailConnected())) {
      const onTickets = await rowsIn(place, 'tickets', 'id', [...new Set(theirs.map((row) => String(row['ticket_id'])))]);
      const inboxes = new Map((await rowsIn(place, 'inboxes', 'id', [...new Set(onTickets.map((row) => textOf(row['inbox_id'])).filter((id): id is string => id !== null))])).map((row) => [String(row['id']), textOf(row['address'])]));
      const inboxOf = new Map(onTickets.map((row) => [String(row['id']), inboxes.get(String(row['inbox_id'])) ?? null]));
      for (const row of theirs.filter((one) => one['source'] === 'email')) {
        const mailbox = inboxOf.get(String(row['ticket_id'])) ?? null;
        if (mailbox !== null) mailboxCopies.set(mailbox, (mailboxCopies.get(mailbox) ?? 0) + 1);
      }
    }
    /** The sender's address kept beside their words goes with them. */
    const senderGone = (name: DeskTableName): Row => ({ ...(rows.has(name, 'address') ? { address: null } : {}), ...(rows.has(name, 'address_key') ? { address_key: null } : {}) });
    if (write !== null) {
      for (const row of theirs) await rows.update('messages', String(row['id']), { body: write.marker, ...(rows.has('messages', 'full_text') ? { full_text: null } : {}), ...senderGone('messages') });
      for (const row of staffs.filter((one) => changed(one['body']) || changed(one['full_text']))) {
        await rows.update('messages', String(row['id']), { body: strip(row['body']) ?? '', ...(rows.has('messages', 'full_text') && textOf(row['full_text']) !== null ? { full_text: strip(row['full_text']) } : {}) });
      }
      for (const row of files) {
        const fileId = await boundFile(place, 'files', row);
        if (fileId !== null) fileIds.push(fileId);
        await rows.remove('files', { id: String(row['id']) });
      }
    }

    // Notes: the name taken out where a rule finds it; every one on their tickets counted for a person to read. A mail of
    // theirs let in as a note elsewhere, or a note quoting their address, loses them too; its files are theirs.
    const noted = await wordsOf(found, 'notes');
    const quoted = await quoting(place, 'notes', 'body', person.addresses);
    const notes = new Map<string, Row>([...noted.own, ...noted.others, ...noted.elsewhere, ...quoted].map((row) => [String(row['id']), row]));
    counts.notes = noted.own.length + noted.others.length;
    const sentNotes = new Set([...noted.own, ...noted.elsewhere].filter((row) => textOf(row['address']) !== null || textOf(row['address_key']) !== null).map((row) => String(row['id'])));
    // The facts a trusted caller sent with a request of theirs: named by the request's first history line, theirs whole.
    // The digest of their words beside them goes too: a repeat of that request after the erase is told it was another.
    const facts = new Set<string>();
    for (const event of await rowsIn(place, 'events', 'ticket_id', ticketIds)) {
      const data = event['kind'] === 'created' ? eventData(event['data']) : {};
      if (data['via'] !== 'intake') continue;
      if (typeof data['facts'] === 'string') facts.add(data['facts']);
      if (write !== null && data['digest'] !== undefined && data['digest'] !== null) await rows.update('events', String(event['id']), { data: { ...data, digest: null } });
    }
    if (write !== null) {
      for (const row of notes.values()) {
        const id = String(row['id']);
        const sender = sentNotes.has(id) ? senderGone('notes') : {};
        if (facts.has(id) && sentNotes.has(id)) await rows.update('notes', id, { body: write.marker, ...sender });
        else if (changed(row['body']) || Object.keys(sender).length > 0) await rows.update('notes', id, { body: strip(row['body']) ?? '', ...sender });
      }
    }
    const noteFiles = await rowsIn(place, 'noteFiles', 'note_id', [...notes.keys()]);
    const sentFiles = noteFiles.filter((row) => sentNotes.has(String(row['note_id'])));
    counts.noteFiles = sentFiles.length;
    if (write !== null) {
      for (const row of sentFiles) {
        const fileId = await boundFile(place, 'noteFiles', row);
        if (fileId !== null) fileIds.push(fileId);
        await rows.remove('noteFiles', { id: String(row['id']) });
      }
      for (const row of noteFiles.filter((one) => !sentNotes.has(String(one['note_id'])) && changed(one['name']))) await rows.update('noteFiles', String(row['id']), { name: strip(row['name']) ?? '' });
    }

    // Chat lines: the visitor's read as the marker (theirs wherever their chat was added), the rest lose the name.
    const chatted = await wordsOf(found, 'chatLines');
    const lines = [...chatted.own, ...chatted.elsewhere];
    const visitor = lines.filter((row) => row['side'] === 'visitor');
    counts.chatLines = visitor.length;
    if (write !== null) {
      for (const row of visitor) await rows.update('chatLines', String(row['id']), { body: write.marker, ...senderGone('chatLines') });
      for (const row of [...lines.filter((one) => one['side'] !== 'visitor'), ...chatted.others]) {
        const sender = textOf(row['address']) !== null && chatted.others.every((other) => other['id'] !== row['id']) ? senderGone('chatLines') : {};
        if (changed(row['body']) || Object.keys(sender).length > 0) await rows.update('chatLines', String(row['id']), { body: strip(row['body']) ?? '', ...sender });
      }
    }

    // A rating's comment.
    const ratings = rows.has('ratings', 'comment') ? (await rowsIn(place, 'ratings', 'ticket_id', ticketIds)).filter((row) => textOf(row['comment']) !== null) : [];
    counts.ratingComments = ratings.length;
    if (write !== null) for (const row of ratings) await rows.update('ratings', String(row['id']), { comment: null });

    // Their address on anyone's ticket, and the mail held from it.
    const cc = await byAddress(place, 'people', person.addresses, found.addressKeys, found.until);
    counts.cc = cc.length;
    const held = await byAddress(place, 'held', person.addresses, found.addressKeys, found.until);
    counts.held = held.length;
    if (write !== null) {
      for (const row of cc) await rows.remove('people', { id: String(row['id']) });
      for (const row of held) await rows.remove('held', { id: String(row['id']) });
    }

    // The desk's list leaves out a customer who was erased, and their page says when.
    if (write !== null && rows.has('customers', 'erased_at')) {
      for (const row of await rowsIn(place, 'customers', 'id', found.customers)) {
        if ((row['erased_at'] ?? null) === null) await rows.update('customers', String(row['id']), { erased_at: rows.instant('customers', 'erased_at', Date.now()) });
      }
    }

    // Their addresses: the second ones go, the main one is emptied as the customer row is.
    const emails = new Map<string, Row>();
    for (const row of await rowsIn(place, 'emails', 'customer_id', found.customers)) emails.set(String(row['id']), row);
    for (const row of await byAddress(place, 'emails', person.addresses, found.addressKeys)) emails.set(String(row['id']), row);
    counts.addresses = emails.size;
    if (write !== null) {
      const of = rows.table('emails');
      const mains = new Set(found.customers);
      const mainOf = new Map<string, string>();
      for (const row of [...emails.values()].sort((a, b) => String(a['id']).localeCompare(String(b['id']), 'en', { numeric: true }))) {
        const customer = textOf(row['customer_id']);
        // The first row of an erased customer is the one kept, emptied; another customer's row of this address goes.
        if (customer !== null && mains.has(customer) && !mainOf.has(customer)) mainOf.set(customer, String(row['id']));
      }
      const kept = new Set(mainOf.values());
      for (const row of emails.values()) {
        const id = String(row['id']);
        if (!kept.has(id)) {
          await rows.remove('emails', { id });
          continue;
        }
        const values: Row = {};
        const facts = columnFacts(of, 'address');
        if (facts !== null) {
          const blank = blankValue(facts, 'email', place.target.dialect, write.erasedName, row['address']);
          if ('value' in blank) values['address'] = blank.value;
        }
        if (rows.has('emails', 'address_key')) values['address_key'] = null;
        await rows.update('emails', id, values);
      }
    }
    return { counts, openTickets, mailboxCopies, fileIds };
  }

  return {
    async preview(input) {
      const desks = await find(input);
      if (desks.length === 0) return { desk: null, goes: [] };
      const part: DeskErasePart = { tickets: 0, agentReplies: 0, notesToCheck: 0, openTickets: [], items: Object.fromEntries(DESK_ERASE_ITEMS.map((key) => [key, 0])) as Record<DeskEraseItem, number>, mailboxCopies: [] };
      const mailboxes = new Map<string, number>();
      const goes: DeskErasePreview['goes'] = [];
      for (const found of desks) {
        const { counts, openTickets, mailboxCopies } = await step(found, null);
        part.tickets += counts.tickets;
        part.agentReplies += counts.agentReplies;
        part.notesToCheck += counts.notes;
        part.openTickets.push(...openTickets);
        for (const key of DESK_ERASE_ITEMS) {
          part.items[key] += counts[key];
          const table = found.place.table(ITEM_TABLE[key]);
          if (counts[key] > 0 && table !== null) goes.push({ connectionId: found.place.target.connectionId, table, label: key, count: counts[key] });
        }
        for (const [mailbox, count] of mailboxCopies) mailboxes.set(mailbox, (mailboxes.get(mailbox) ?? 0) + count);
      }
      part.mailboxCopies = [...mailboxes].map(([mailbox, count]) => ({ mailbox, count }));
      return { desk: part, goes };
    },

    async erase(input) {
      const desks = await find(input);
      if (desks.length === 0) return { counts: null, fileIds: [], tickets: [] };
      const write = { erasedName: await deps.erasedName(), marker: await deps.marker() };
      const counts: Record<string, number> = {};
      const fileIds: string[] = [];
      const tickets: DeskEraseDone['tickets'] = [];
      for (const found of desks) {
        tickets.push(...found.tickets.map((row) => ({ connectionId: found.place.target.connectionId, table: found.place.target.tickets.id, key: String(row['id']) })));
        const done = await step(found, write);
        for (const [key, count] of Object.entries(done.counts)) counts[COUNT_KEYS[key as keyof typeof COUNT_KEYS]] = (counts[COUNT_KEYS[key as keyof typeof COUNT_KEYS]] ?? 0) + count;
        fileIds.push(...done.fileIds);
      }
      return { counts, fileIds, tickets };
    },
  };
}
