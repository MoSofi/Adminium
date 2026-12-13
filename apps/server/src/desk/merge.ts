// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TICKET MERGED INTO ANOTHER, THE MERGE UNDONE, A TICKET SPLIT, AND A
 * FOLLOW-UP OF A CLOSED ONE: the door's moves of rows between tickets. Each
 * is one transaction holding every ticket's name it touches (sorted, so two
 * merges never wait on each other crosswise).
 *
 *   merge      the thread of one ticket moved onto another of the same
 *              customer: its messages, notes, files, chat lines, tags and held
 *              mail, and the link of each chat made into it or added to it
 *              (`became_key`), each moved row written down in the merge's moves, so the
 *              undo is a replay of them. A row that keeps `merged_from` is
 *              marked with the ticket it came from unless it already names
 *              one. A Cc is never carried across: the people on one request
 *              are not told of another. Refused when the two are different
 *              customers, when either waits on its address, or when the one
 *              merged into is closed. The merged ticket's live rounds stop
 *              with it, void (the wait goes on on the other ticket), and a
 *              reply its customer was waiting for runs on there, from when
 *              they began to wait: a ticket waiting on the customer, or
 *              solved, that takes open work opens again.
 *   unmerge    the moves played back: every moved row still on the other
 *              ticket goes home, and with it each mail that landed there
 *              through the merged ticket's own thread since (its
 *              `merged_from`). What was written on the other ticket itself
 *              since stays there, counted. A stopped round keeps its result,
 *              so each round the merge stopped runs on in a new round of its
 *              clock, from the minutes it had counted. Refused once the other
 *              ticket has since been merged or split, or either was erased.
 *   split      messages of a ticket (with their files) moved to a new ticket
 *              of the same customer; at least one stays. Its clocks run from
 *              the messages it took: the first or next reply from its newest
 *              customer message when nobody answered it there, and the
 *              resolution from its first.
 *   follow-up  a closed request followed up by a person: a new ticket naming
 *              it, for the same customer, open and theirs, with no clock (no
 *              one waits on it yet). One still open is answered instead.
 *
 * A merge, its undo and a split change who a ticket's links may reach: each
 * ticket's links are made again once the move has committed
 * (`rotateTicketLinks`), so an old personal link or reply token opens
 * neither. A customer's reply to the merged ticket still threads by its
 * Message-ID, and lands where that ticket now is.
 */
import { randomUUID } from 'node:crypto';

import { DESK_OPEN_STATES, DESK_PRIORITY_RANK, deskCore, type DeskState } from '@adminium/manifest';
import { documentSequencesRepo, type MetaDb } from '@adminium/meta';

import { withNamedLocks } from '../crud/capacity/locks.js';
import type { SequenceStore } from '../crud/decided-columns.js';
import type { Row } from '../crud/mask.js';
import { instantOf } from '../crud/states.js';
import { ForbiddenError, NotFoundError, ValidationFailedError } from '../errors.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { calendarOf, hoursOfTeam, readRounds, saveRound, stampTicket, type DeskClockPlace, type DeskClockRow } from './clocks.js';
import { deskDoorRows, flagOf, textOf, wholeOf, type DeskDoorPlace, type DeskDoorRows, type DeskTableName } from './door-rows.js';
import { chatLineOf } from './chat.js';
import { deskTicketCodeValues } from './intake.js';
import { ticketLock } from './locks.js';
import type { DeskLinks } from './mail/links.js';
import type { DeskTarget } from './mail/rows.js';
import { customerStateOf, moveTicketState, startRounds } from './state.js';
import { DeskRefusedError, workable, type DeskActor, type DeskDone, type DeskPlace, type DeskStaffChange } from './staff.js';

/** The tables whose rows a merge moves, beside held mail. A Cc (`people`) never moves. */
const MOVED: readonly DeskTableName[] = ['messages', 'notes', 'files', 'noteFiles', 'chatLines', 'ticketTags'];
/** The tables whose rows are one a ticket and a value: a row the other ticket has already stays where it is. */
const UNIQUE_ON: Partial<Record<DeskTableName, string>> = { ticketTags: 'tag_id', chatLines: 'chat_message_id' };
/** The most rows of one table one move takes: a larger thread is refused rather than half moved. */
export const DESK_MOVE_MAX = 5000;
/** The most messages one split names. */
export const DESK_SPLIT_MAX = 200;
/** A round of a clock stopped by a merge, as its moves write it down. */
const CLOCK_MOVE = 'clocks';
/** A chat linked to the ticket, as its moves write it down (`addOn:conversation`). */
const CHAT_MOVE = 'chat';

/**
 * The chats linked to a ticket, as the chat's own store keeps them: moved to
 * another ticket in the caller's transaction (a merge), or back (its undo).
 */
export interface DeskMergeChats {
  /**
   * The chats on the desk's database, read before the move's transaction
   * opens (a chat's own reads never wait on it): each relinks inside it.
   */
  on(target: DeskTarget): Promise<DeskChatRelinker>;
}

/** Relinks the chats of one desk's database, on the move's transaction. */
export interface DeskChatRelinker {
  /** Answers each chat moved, as `addOn:conversation`, and the announcement to make once committed. `only`: those named. */
  relink(input: { from: string; to: string; only?: readonly string[] | undefined }, db: DeskTarget['db']): Promise<{ moved: string[]; announce: () => void }>;
}

export interface DeskMergeDeps {
  meta: MetaDb;
  /** The chats linked to tickets, once the live chat joins. */
  chats?: (() => DeskMergeChats | null) | undefined;
  links: Pick<DeskLinks, 'rotateTicketLinks'>;
  /** Running numbers for a new ticket's code; the meta store's by default. */
  sequences?: SequenceStore | undefined;
  log?: { warn(fields: Record<string, unknown>, message: string): void } | undefined;
}

export interface DeskMerged {
  ticket: string;
  into: string;
  /** How many rows of each table moved. */
  moved: Record<string, number>;
}

export interface DeskUnmerged {
  ticket: string;
  from: string;
  /** How many rows of each table went home. */
  moved: Record<string, number>;
  /** Messages written on the other ticket since the merge, which stay there. */
  stayed: number;
}

export interface DeskOpened {
  ticket: string;
  code: string | null;
  /** False when a follow-up still open was found instead. */
  created: boolean;
}

const placeOf = (target: DeskTarget, db = target.db): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db, dialect: target.dialect });
const clocksOf = (place: DeskDoorPlace): DeskClockPlace => ({ view: place.view, rule: place.rule, db: place.db, dialect: place.dialect });
const history = (rows: DeskDoorRows, ticketId: string, kind: string, data: Row, at: number, by: string | null) =>
  rows.insert('events', { ticket_id: ticketId, kind, by_user_id: by, data, at: rows.instant('events', 'at', at) });
const isOpen = (state: unknown): boolean => (DESK_OPEN_STATES as readonly string[]).includes(String(state));

async function calendarFor(place: DeskDoorPlace, team: string | null) {
  const clocks = clocksOf(place);
  return (await calendarOf(clocks, await hoursOfTeam(clocks, team))).calendar;
}

/** Every row of a table on a ticket, or a refusal when there are more than one move takes. */
async function allOf(rows: DeskDoorRows, name: DeskTableName, equal: Row): Promise<Row[]> {
  const found = await rows.where(name, equal, DESK_MOVE_MAX + 1);
  if (found.length > DESK_MOVE_MAX) throw new DeskRefusedError(422, 'DESK_MOVE_TOO_LARGE', 'This ticket holds more than one move takes.', { table: name, most: DESK_MOVE_MAX });
  return found;
}

/** Whether two tickets are one customer's: the same customer, or with none on either, the same address. */
function oneCustomer(a: Row, b: Row): boolean {
  const first = textOf(a['customer_id']);
  const second = textOf(b['customer_id']);
  if (first !== null && second !== null) return first === second;
  const one = textOf(a['email']);
  const other = textOf(b['email']);
  return one !== null && other !== null && normaliseAddress(one) === normaliseAddress(other);
}

/** The ticket, or 404; refused when it is merged into another. */
/** A ticket marked as spam is moved by nothing: it is let back in first (the same refusal as the staff verbs'). */
export function notSpam(ticket: Row): void {
  if (textOf(ticket['spam_at']) !== null) throw new DeskRefusedError(409, 'DESK_TICKET_SPAM', 'This ticket is marked as spam: say it is not spam first.');
}

const bump = (rows: DeskDoorRows, ticket: Row, at: number, more: Row = {}) =>
  rows.update('tickets', String(ticket['id']), { thread_version: wholeOf(ticket['thread_version'], 0) + 1, updated_at: rows.instant('tickets', 'updated_at', at), ...more });

export function createDeskMerge(deps: DeskMergeDeps) {
  const sequences = deps.sequences ?? documentSequencesRepo(deps.meta);

  /** Each ticket's links made again, once the move has committed. A failure leaves the move in, and says so. */
  /** `keepEpoch`: a merge and its undo keep the reply tokens sent before (they follow the merge, and come home with the undo). */
  async function rotate(target: DeskPlace, tickets: readonly string[], at: number, keepEpoch = false): Promise<void> {
    for (const ticketId of tickets) {
      try {
        await deps.links.rotateTicketLinks(target, { ticketId, at, keepEpoch });
      } catch (error) {
        deps.log?.warn({ err: error, ticket: ticketId }, 'desk: a moved ticket’s links could not be made again');
      }
    }
  }

  /** The chats of the desk's database, when the live chat has joined. */
  async function chatsOn(target: DeskPlace): Promise<DeskChatRelinker | null> {
    const chats = deps.chats?.() ?? null;
    return chats === null ? null : chats.on(target);
  }

  /** What the chats' store wrote in a move's transaction, told once it stood. */
  function tell(announced: readonly (() => void)[]): void {
    for (const one of announced) {
      try {
        one();
      } catch (error) {
        deps.log?.warn({ err: error }, 'desk: a moved chat could not be announced');
      }
    }
  }

  /** The ticket as it stands now, for the announcement. */
  async function changed(rows: DeskDoorRows, target: DeskPlace, before: Row, verb: string, into: DeskStaffChange[]): Promise<void> {
    const after = (await rows.byId('tickets', String(before['id']))) ?? before;
    if (JSON.stringify(after) !== JSON.stringify(before)) into.push({ target, before, after, verb });
  }

  async function merge(target: DeskPlace, actor: DeskActor, ticketId: string, intoId: string, at: number): Promise<DeskDone<DeskMerged>> {
    if (ticketId === intoId) throw new DeskRefusedError(422, 'DESK_MERGE_SELF', 'A ticket is merged into another one.');
    const mergeId = randomUUID();
    const changes: DeskStaffChange[] = [];
    const announced: (() => void)[] = [];
    const chats = await chatsOn(target);
    const result = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId), ticketLock(target.connectionId, intoId)], async (db): Promise<DeskMerged> => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      const source = await workable(rows, ticketId);
      const into = await workable(rows, intoId);
      if (into['state'] === 'closed') throw new DeskRefusedError(409, 'DESK_TICKET_CLOSED', 'A closed request takes nothing more: choose one still open.');
      if (source['address_state'] === 'pending' || into['address_state'] === 'pending') throw new DeskRefusedError(409, 'DESK_ADDRESS_PENDING', 'A request waiting on its address is not merged until it is confirmed.');
      if (!oneCustomer(source, into)) throw new DeskRefusedError(409, 'DESK_TWO_CUSTOMERS', 'These are two customers’ requests: one is never merged into the other.');

      const moved: Record<string, number> = {};
      const record = (table: string, rowId: string) => rows.insert('mergeMoves', { merge_id: mergeId, table_key: table, row_id: rowId, from_ticket: ticketId, at: rows.instant('mergeMoves', 'at', at) });
      for (const name of MOVED) {
        if (!rows.has(name, 'ticket_id')) continue;
        const unique = UNIQUE_ON[name];
        const there = unique === undefined ? null : new Set((await allOf(rows, name, { ticket_id: intoId })).map((row) => String(row[unique])));
        for (const row of await allOf(rows, name, { ticket_id: ticketId })) {
          if (there !== null && unique !== undefined && there.has(String(row[unique]))) continue;
          const id = String(row['id']);
          await rows.update(name, id, { ticket_id: intoId, ...(rows.has(name, 'merged_from') && textOf(row['merged_from']) === null ? { merged_from: ticketId } : {}) });
          await record(name, id);
          moved[name] = (moved[name] ?? 0) + 1;
        }
      }
      // Mail held for a person goes where the work now is: released, it lands there.
      for (const row of await allOf(rows, 'held', { ticket_id: ticketId, state: 'held' })) {
        await rows.update('held', String(row['id']), { ticket_id: intoId });
        await record('held', String(row['id']));
        moved['held'] = (moved['held'] ?? 0) + 1;
      }

      // A chat linked to it is linked to where its lines now are.
      if (chats !== null) {
        const relinked = await chats.relink({ from: ticketId, to: intoId }, db);
        for (const chat of relinked.moved) await record(CHAT_MOVE, chat);
        if (relinked.moved.length > 0) moved['chats'] = relinked.moved.length;
        announced.push(relinked.announce);
      }

      // Its live rounds stop with it, void: the wait they measured goes on on the other ticket.
      const clocks = clocksOf(place);
      const calendar = await calendarFor(place, textOf(source['team_id']));
      const rounds = await readRounds(clocks, ticketId);
      const waitedFrom = rounds.filter((row) => (row.name === 'first' || row.name === 'next') && row.state.stoppedAt === null && row.state.runningSince !== null).reduce<number | null>((first, row) => (first === null ? row.startedAt : Math.min(first, row.startedAt)), null);
      for (const row of rounds) {
        if (row.state.stoppedAt !== null) continue;
        await saveRound(clocks, { ...row, state: deskCore.voidRound(calendar, row.state, at) });
        await record(CLOCK_MOVE, `${row.name}:${String(row.round)}`);
      }
      await bump(rows, source, at, { merged_into: intoId, portal_open: false });
      await stampTicket(clocks, ticketId, calendar);
      await bump(rows, into, at);
      await history(rows, ticketId, 'merged', { into: intoId, merge: mergeId, moved }, at, actor.userId);
      await history(rows, intoId, 'merged', { from: ticketId, merge: mergeId, moved }, at, actor.userId);
      // Open work taken onto a solved request: it is not solved after all.
      if (into['state'] === 'solved' && isOpen(source['state'])) await moveTicketState(place, intoId, 'open', { by: actor.userId, why: 'merged', at, data: { from: ticketId } });
      // A customer waiting on an answer there waits on one here, from when they began to: a request waiting on them is theirs to answer again.
      const answering = (await readRounds(clocks, intoId)).some((row) => (row.name === 'first' || row.name === 'next') && row.state.stoppedAt === null);
      const carried = waitedFrom !== null && !answering;
      if (carried && (await rows.byId('tickets', intoId))?.['state'] === 'waiting') await moveTicketState(place, intoId, 'open', { by: actor.userId, why: 'merged', at, data: { from: ticketId } });
      const now = (await rows.byId('tickets', intoId)) ?? into;
      if (carried && isOpen(now['state'])) await startRounds(place, now, ['next'], waitedFrom);
      else await stampTicket(clocks, intoId, await calendarFor(place, textOf(now['team_id'])));
      await changed(rows, target, source, 'merge', changes);
      await changed(rows, target, into, 'merge', changes);
      return { ticket: ticketId, into: intoId, moved };
    });
    return { result, changes, after: async () => (tell(announced), await rotate(target, [ticketId, intoId], at, true), result) };
  }

  async function unmerge(target: DeskPlace, actor: DeskActor, ticketId: string, at: number, reaches?: (ticketId: string) => Promise<boolean>): Promise<DeskDone<DeskUnmerged>> {
    const named = await deskDoorRows(placeOf(target)).byId('tickets', ticketId);
    if (named === null) throw new NotFoundError('Ticket not found.');
    const intoId = textOf(named['merged_into']);
    if (intoId === null) throw new DeskRefusedError(409, 'DESK_NOT_MERGED', 'This ticket is not merged into another.');
    // Its rows come back from the ticket it went into: that one is changed too.
    if (reaches !== undefined && !(await reaches(intoId))) throw new ForbiddenError('You may not change the ticket it was merged into.', 'FORBIDDEN', { reason: 'DESK_NO_UPDATE_REACH' });
    const changes: DeskStaffChange[] = [];
    const announced: (() => void)[] = [];
    const chats = await chatsOn(target);
    const result = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId), ticketLock(target.connectionId, intoId)], async (db): Promise<DeskUnmerged> => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      const source = await rows.byId('tickets', ticketId);
      // Undone or merged elsewhere between the read and the lock: asked again, it names the ticket it is in now.
      if (source === null || textOf(source['merged_into']) !== intoId) throw new DeskRefusedError(409, 'DESK_MERGE_MOVED', 'This merge changed while you looked: look again.', { retry: true });
      const into = await rows.byId('tickets', intoId);
      if (into === null) throw new NotFoundError('Ticket not found.');
      notSpam(source);
      notSpam(into);
      // Every move, a page at a time: a merge of many rows is undone as wholly as it was made.
      const moves = await rows.every('mergeMoves', { from_ticket: ticketId });
      const mergedAt = moves.reduce<number | null>((first, move) => {
        const when = instantOf(move['at']);
        return when === null ? first : first === null ? when : Math.min(first, when);
      }, null);
      const refuse = (reason: string, message: string) => new DeskRefusedError(409, 'DESK_UNDO_REFUSED', message, { reason });
      if (textOf(into['merged_into']) !== null) throw refuse('merged-again', 'The ticket it went into has been merged since: undo that first.');
      const erased = async (id: string) => (await rows.where('events', { ticket_id: id, kind: 'erased' }, 1)).length > 0;
      if (flagOf(source['link_stopped']) || flagOf(into['link_stopped']) || (await erased(ticketId)) || (await erased(intoId))) throw refuse('erased', 'A customer of these requests was erased: the merge stays.');
      const since = (await rows.every('events', { ticket_id: intoId, kind: 'split' })).some((event) => mergedAt === null || (instantOf(event['at']) ?? 0) >= mergedAt);
      if (since) throw refuse('split', 'The ticket it went into has been split since: the merge stays.');

      const moved: Record<string, number> = {};
      const home = async (name: DeskTableName, row: Row): Promise<void> => {
        const back: Row = { ticket_id: ticketId };
        if (rows.has(name, 'merged_from') && textOf(row['merged_from']) === ticketId) back['merged_from'] = null;
        await rows.update(name, String(row['id']), back);
        moved[name] = (moved[name] ?? 0) + 1;
      };
      const stopped: string[] = [];
      const chatsMoved: string[] = [];
      for (const move of moves) {
        const name = String(move['table_key']);
        if (name === CLOCK_MOVE) {
          stopped.push(String(move['row_id']));
          continue;
        }
        if (name === CHAT_MOVE) {
          chatsMoved.push(String(move['row_id']));
          continue;
        }
        if (name !== 'held' && !MOVED.includes(name as DeskTableName)) continue;
        const row = await rows.byId(name as DeskTableName, String(move['row_id']));
        // Only a row still where the merge put it goes home.
        if (row !== null && String(row['ticket_id']) === intoId) await home(name as DeskTableName, row);
      }
      // Mail that came through this ticket's own thread while it was merged: it answered this one.
      const came: string[] = [];
      for (const name of MOVED) {
        if (!rows.has(name, 'merged_from')) continue;
        for (const row of await rows.every(name, { ticket_id: intoId, merged_from: ticketId })) {
          await home(name, row);
          if (name === 'messages') came.push(String(row['id']));
        }
      }
      for (const message of came) for (const row of await rows.every('files', { ticket_id: intoId, message_id: message })) await home('files', row);
      // The chats the merge moved, linked back: only those still linked where it put them.
      if (chats !== null && chatsMoved.length > 0) {
        const relinked = await chats.relink({ from: intoId, to: ticketId, only: chatsMoved }, db);
        if (relinked.moved.length > 0) moved['chats'] = relinked.moved.length;
        announced.push(relinked.announce);
        // …with the lines it wrote while merged, copied where its link then led.
        const kept = new Set((await rows.every('chatLines', { ticket_id: ticketId })).map((row) => String(row['chat_message_id'])));
        const there = await rows.every('chatLines', { ticket_id: intoId });
        for (const chat of relinked.moved) {
          // The whole key, add-on and chat: another add-on's chat of the same number is not this one.
          for (const row of there) {
            const key = String(row['chat_message_id']);
            if (chatLineOf(key, chat) && !kept.has(key)) await home('chatLines', row);
          }
        }
      }
      const stayed = mergedAt === null ? 0 : (await rows.every('messages', { ticket_id: intoId })).filter((row) => (instantOf(row['created_at']) ?? 0) >= mergedAt).length;

      // A stopped round keeps its result: each the merge stopped runs on in a new round, from the minutes it had.
      const clocks = clocksOf(place);
      const calendar = await calendarFor(place, textOf(source['team_id']));
      const rounds = await readRounds(clocks, ticketId);
      if (isOpen(source['state'])) {
        for (const key of stopped) {
          const [name, round] = key.split(':');
          const was = rounds.find((row) => row.name === name && row.round === Number(round));
          if (was === undefined || was.state.outcome !== 'void' || rounds.some((row) => row.name === was.name && row.state.stoppedAt === null)) continue;
          const next = rounds.filter((row) => row.name === was.name).reduce((top, row) => Math.max(top, row.round), 0) + 1;
          const paused = source['state'] === 'waiting' && was.state.basis === 'business';
          const runs: DeskClockRow = { ...was, id: null, round: next, state: { ...was.state, runningSince: paused ? null : deskCore.onMinute(at), stoppedAt: null, outcome: null } };
          await saveRound(clocks, runs);
          rounds.push(runs);
        }
      }
      await bump(rows, source, at, { merged_into: null, portal_open: source['address_state'] === 'confirmed' && !flagOf(source['link_stopped']) });
      await stampTicket(clocks, ticketId, calendar);
      await bump(rows, into, at);
      await stampTicket(clocks, intoId, await calendarFor(place, textOf(into['team_id'])));
      await rows.remove('mergeMoves', { from_ticket: ticketId });
      await history(rows, ticketId, 'unmerged', { from: intoId, moved, stayed }, at, actor.userId);
      await history(rows, intoId, 'unmerged', { ticket: ticketId, moved, stayed }, at, actor.userId);
      await changed(rows, target, source, 'unmerge', changes);
      await changed(rows, target, into, 'unmerge', changes);
      return { ticket: ticketId, from: intoId, moved, stayed };
    });
    return { result, changes, after: async () => (tell(announced), await rotate(target, [ticketId, intoId], at, true), result) };
  }

  /** A new ticket for the same customer as `from`, as the desk opens one: its code, its words, and no clock yet. */
  async function openLike(place: DeskDoorPlace, rows: DeskDoorRows, from: Row, given: Row, at: number): Promise<Row> {
    const priority = (textOf(from['priority']) ?? 'normal') as keyof typeof DESK_PRIORITY_RANK;
    const state = String(given['state'] ?? 'open') as DeskState;
    const values: Row = {
      subject: textOf(from['subject']) ?? '',
      body: '',
      name: textOf(from['name']),
      email: textOf(from['email']),
      customer_id: textOf(from['customer_id']),
      inbox_id: textOf(from['inbox_id']),
      team_id: textOf(from['team_id']),
      topic_id: textOf(from['topic_id']),
      customer_state: customerStateOf(state),
      portal_open: from['address_state'] === 'confirmed' && !flagOf(from['link_stopped']),
      priority: priority in DESK_PRIORITY_RANK ? priority : 'normal',
      priority_rank: DESK_PRIORITY_RANK[priority] ?? DESK_PRIORITY_RANK.normal,
      source: 'staff',
      thread_version: 1,
      epoch: 0,
      address_state: textOf(from['address_state']) ?? 'unverified',
      // The personal link starts closed: the first mail that carries it opens it for 30 days.
      link_expires_at: rows.instant('tickets', 'link_expires_at', at),
      created_at: rows.instant('tickets', 'created_at', at),
      updated_at: rows.instant('tickets', 'updated_at', at),
      ...given,
    };
    if (textOf(from['language']) !== null) values['language'] = textOf(from['language']);
    return rows.insert('tickets', await deskTicketCodeValues(place, values, sequences));
  }

  async function split(target: DeskPlace, actor: DeskActor, ticketId: string, input: { messages: readonly string[]; subject: string | null }, at: number): Promise<DeskDone<DeskOpened>> {
    const wanted = new Set(input.messages);
    if (wanted.size === 0 || wanted.size > DESK_SPLIT_MAX) throw new ValidationFailedError(`A split takes 1 to ${String(DESK_SPLIT_MAX)} messages.`, { fields: { messages: { code: 'invalid' } } });
    const changes: DeskStaffChange[] = [];
    const result = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db): Promise<DeskOpened> => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      const before = await workable(rows, ticketId);
      if (before['state'] === 'closed') throw new DeskRefusedError(409, 'DESK_TICKET_CLOSED', 'A closed request is not split: follow it up instead.');
      if (before['address_state'] === 'pending') throw new DeskRefusedError(409, 'DESK_ADDRESS_PENDING', 'A request waiting on its address is not split until it is confirmed.');
      const thread = await allOf(rows, 'messages', { ticket_id: ticketId });
      const taken = thread.filter((row) => wanted.has(String(row['id'])));
      if (taken.length !== wanted.size) throw new ValidationFailedError('A message to split off is not on this ticket.', { reason: 'DESK_NOT_ON_TICKET', fields: { messages: { code: 'invalid' } } });
      if (taken.length === thread.length) throw new DeskRefusedError(422, 'DESK_SPLIT_ALL', 'A split leaves at least one message where it was.');
      const when = (row: Row) => instantOf(row['created_at']) ?? at;
      taken.sort((a, b) => when(a) - when(b));
      const first = taken[0]!;
      const answered = taken.some((row) => row['side'] === 'agent');
      const subject = input.subject?.trim() || textOf(before['subject']) || '';
      const opened = await openLike(place, rows, before, { subject, body: textOf(first['body']) ?? '', state: answered ? 'open' : 'new', assignee_id: textOf(before['assignee_id']), assigned_at: textOf(before['assignee_id']) === null ? null : rows.instant('tickets', 'assigned_at', at), source: textOf(before['source']) ?? 'staff' }, at);
      const id = String(opened['id']);
      let files = 0;
      for (const row of taken) {
        await rows.update('messages', String(row['id']), { ticket_id: id });
        for (const file of await allOf(rows, 'files', { ticket_id: ticketId, message_id: String(row['id']) })) {
          await rows.update('files', String(file['id']), { ticket_id: id });
          files += 1;
        }
      }
      await history(rows, id, 'created', { source: 'split', split_from: ticketId, messages: taken.length }, at, actor.userId);
      await history(rows, ticketId, 'split', { to: id, messages: taken.length, files }, at, actor.userId);
      await bump(rows, before, at);
      // Its clocks from the messages it took: a customer still unanswered there waits from their newest word.
      const fresh = (await rows.byId('tickets', id)) ?? opened;
      await startRounds(place, fresh, ['resolution'], when(first));
      const spoken = taken.filter((row) => row['side'] === 'customer' || row['side'] === 'agent');
      const last = spoken[spoken.length - 1];
      if (last !== undefined && last['side'] === 'customer') await startRounds(place, fresh, [answered ? 'next' : 'first'], when(last));
      await changed(rows, target, before, 'split', changes);
      return { ticket: id, code: textOf(fresh['code']), created: true };
    });
    return { result, changes, after: async () => (await rotate(target, [ticketId], at), result) };
  }

  async function followUp(target: DeskPlace, actor: DeskActor, ticketId: string, input: { subject: string | null }, at: number): Promise<DeskDone<DeskOpened>> {
    const changes: DeskStaffChange[] = [];
    const result = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db): Promise<DeskOpened> => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      const before = await workable(rows, ticketId);
      if (before['state'] !== 'closed') throw new DeskRefusedError(409, 'DESK_NOT_CLOSED', 'Only a closed request is followed up: answer this one.');
      // One still open is the follow-up: two presses make one.
      const open = (await allOf(rows, 'tickets', { follow_up_of: ticketId })).filter((row) => textOf(row['merged_into']) === null && isOpen(row['state']));
      const found = open[open.length - 1];
      if (found !== undefined) return { ticket: String(found['id']), code: textOf(found['code']), created: false };
      const own = (await rows.where('agents', { user_id: actor.userId }, 1))[0] ?? null;
      const ownId = textOf(own?.['id']);
      const team = textOf(before['team_id']);
      const inTeam = ownId !== null && (team === null || (await rows.where('teamMembers', { team_id: team, agent_id: ownId }, 1)).length > 0);
      const subject = input.subject?.trim() || textOf(before['subject']) || '';
      // Nothing in it yet: the person writes its first message.
      const opened = await openLike(place, rows, before, { subject, state: 'open', thread_version: 0, follow_up_of: ticketId, assignee_id: inTeam ? ownId : null, assigned_at: inTeam ? rows.instant('tickets', 'assigned_at', at) : null }, at);
      const id = String(opened['id']);
      await history(rows, id, 'created', { source: 'staff', follow_up_of: ticketId }, at, actor.userId);
      await history(rows, ticketId, 'follow_up', { ticket: id, by: 'agent' }, at, actor.userId);
      await stampTicket(clocksOf(place), id, await calendarFor(place, team));
      return { ticket: id, code: textOf(opened['code']), created: true };
    });
    return { result, changes, after: null };
  }

  return { merge, unmerge, split, followUp };
}

export type DeskMerge = ReturnType<typeof createDeskMerge>;
