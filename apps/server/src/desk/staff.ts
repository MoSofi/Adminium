// SPDX-License-Identifier: MIT
/**
 * THE DESK'S STAFF VERBS: what a person does to a ticket they reach, each in
 * one transaction under the ticket's name, written by the door alone.
 *
 *   reply      the customer's answer, mailed. Refused before a row is written
 *              while mail is off, when the ticket has no address or one still
 *              waiting on its confirm, when the address is one of ours, on a
 *              merged or closed ticket, when a placeholder is left unfilled,
 *              and when a customer wrote since it was drafted (409
 *              `DESK_NEW_MESSAGE`, the draft kept). A retry key makes a second
 *              press the first. New becomes Open with it; Waiting, On hold and
 *              Solved are kept on the reply and taken once its mail has gone.
 *   note       an internal note, with files; never mailed, never a move
 *   state      a state a person sets: Open, Waiting, On hold, Solved
 *   priority   the priority, and its live rounds held to the new targets
 *   assign     to a person of the ticket's team: anyone holding the desk's
 *              assign right, oneself without it (take) when nobody has it;
 *              a colleague's ticket is taken with the right alone
 *   team       to another team, with the assign right: its person is kept
 *              only when they are in it
 *   tags       tags added and taken off
 *   resend     an undelivered reply sent again, with its own Message-ID
 *
 * A reply's clocks follow its mail (`changed`, joined to `delivery.ts`):
 * taken by the relay, its first- or next-reply round stops at the moment it
 * was written and its kept state is taken, unless the customer wrote since;
 * never sent, the round is void and runs again from where it started, so the
 * customer's wait is counted once. A stopped round keeps its result: a bounce
 * that comes after the relay took the mail starts a next-reply round instead.
 *
 * What each changes is handed back for its caller to announce once it has
 * committed (live screens, the desk's rules, the audit), with the work that
 * waits on the commit: a reply's mail, the files it names.
 */
import { deskCore, type DeskState } from '@adminium/manifest';
import { filesRepo, type MetaDb, type StoredFile } from '@adminium/meta';

import { withNamedLocks } from '../crud/capacity/locks.js';
import type { Row } from '../crud/mask.js';
import { instantOf } from '../crud/states.js';
import { AppError, NotFoundError, ValidationFailedError } from '../errors.js';
import { calendarOf, hoursOfTeam, readRounds, saveRound, stampTicket, type DeskClockPlace, type DeskClockRow } from './clocks.js';
import { deskDoorRows, flagOf, textOf, wholeOf, type DeskDoorPlace, type DeskDoorRows } from './door-rows.js';
import { ticketLock } from './locks.js';
import type { DeskDeliveryChanged } from './mail/delivery.js';
import { mintMessageId } from './mail/keys.js';
import type { DeskMailKeys } from './mail/keys.js';
import { deskOwnMailKey, unconfirmedChat, type DeskMailSend, type DeskOwnMail } from './mail/send.js';
import type { DeskTarget } from './mail/rows.js';
import { byItself, handedOver } from './own-hand.js';
import { moveTicketState, startRounds } from './state.js';

/** A desk, with the reader key its mail is made for. */
export type DeskPlace = DeskTarget & { key: string };

/** Who acts: the person, and whether they hold the desk's assign right. */
export interface DeskActor {
  userId: string;
  canAssign: boolean;
}

/** A ticket changed by a verb, for the announcement once it has committed. */
export interface DeskStaffChange {
  target: DeskPlace;
  before: Row;
  after: Row;
  verb: string;
}

/** A ticket given to a person by someone else (or by the desk's rules): what tells them, once it has committed. */
export type DeskAssignedNotice = (input: { target: DeskPlace; ticketId: string; agentId: string; byUserId: string | null; at: number }) => Promise<void>;

/** A verb's answer, what it changed, and the work that waits on its commit. */
export interface DeskDone<T> {
  result: T;
  changes: DeskStaffChange[];
  /** Run once the changes are announced: never what fails the verb. */
  after: (() => Promise<T>) | null;
}

export interface DeskStaffDeps {
  meta: MetaDb;
  keys: DeskMailKeys;
  mail: DeskMailSend;
  /** Whether an address is one of the desk's own. */
  ownAddress(address: string): Promise<boolean>;
  log?: { warn(fields: Record<string, unknown>, message: string): void } | undefined;
}

/** A refusal of a verb, with its reason in the code. */
export class DeskRefusedError extends AppError {
  constructor(status: 409 | 422, code: string, message: string, details: Record<string, unknown> = {}) {
    super(status, code, message, details);
  }
}

/** The desk's sweep that closes solved requests after its days. */
export const DESK_CLOSE_JOB = 'desk.solved-close';
/** The desk's sweep that hands a reply left queued to the mail queue again. */
export const DESK_SEND_SWEEP_JOB = 'desk.send-sweep';
/** The desk's sweep that asks "Did we help?" once a solved request has stayed solved a day. */
export const DESK_SURVEY_JOB = 'desk.survey';
/** How long a request stays solved before its one question goes. */
export const DESK_SURVEY_AFTER_MS = 24 * 60 * 60_000;
/** How far back the sweep looks: a request solved before then is not asked (a desk that turns the question on asks no old customers). */
export const DESK_SURVEY_WITHIN_MS = 7 * 24 * 60 * 60_000;
/** How long a mail may sit `queued` before the sweep hands it over again. */
export const DESK_QUEUED_STALE_MS = 5 * 60_000;
/** The most files one reply or note carries. */
export const DESK_FILES_MAX = 10;
/** How long a solved request waits before the desk closes it, when the settings row says none. */
const CLOSE_AFTER_DAYS = 7;
const DAY_MS = 24 * 60 * 60_000;

const placeOf = (target: DeskTarget, db = target.db): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db, dialect: target.dialect });
const clocksOf = (place: DeskDoorPlace): DeskClockPlace => ({ view: place.view, rule: place.rule, db: place.db, dialect: place.dialect });

/** A line of a ticket's history. */
const history = (rows: DeskDoorRows, ticketId: string, kind: string, data: Row, at: number, by: string | null) =>
  rows.insert('events', { ticket_id: ticketId, kind, by_user_id: by, data, at: rows.instant('events', 'at', at) });

/** The calendar a ticket's rounds count on now. */
async function calendarFor(place: DeskDoorPlace, team: string | null) {
  const clocks = clocksOf(place);
  return (await calendarOf(clocks, await hoursOfTeam(clocks, team))).calendar;
}

/** The ticket, or 404; refused when it is merged into another (its work is there), or marked as spam (it is let back in first). */
export async function workable(rows: DeskDoorRows, ticketId: string): Promise<Row> {
  const ticket = await rows.byId('tickets', ticketId);
  if (ticket === null) throw new NotFoundError('Ticket not found.');
  if (textOf(ticket['merged_into']) !== null) throw new DeskRefusedError(409, 'DESK_TICKET_MERGED', 'This ticket was merged into another: work on that one.', { into: textOf(ticket['merged_into']) });
  if (textOf(ticket['spam_at']) !== null) throw new DeskRefusedError(409, 'DESK_TICKET_SPAM', 'This ticket is marked as spam: say it is not spam first.');
  return ticket;
}

/** The person's agents row, when they have one. */
async function agentOf(rows: DeskDoorRows, userId: string): Promise<Row | null> {
  return (await rows.where('agents', { user_id: userId }, 1))[0] ?? null;
}

export interface DeskReplyInput {
  body: string;
  /** The thread version the reply was written against. */
  version: number;
  /** Where the ticket goes with it: Open now, or Waiting, On hold, Solved once the mail has gone. Null: as it is. */
  then: DeskState | null;
  retryKey: string | null;
  /** Library files the person uploaded for it. */
  files: readonly string[];
}

export interface DeskReplied {
  message: string;
  delivery: string;
  /** Whether this was a second press of one already sent. */
  again: boolean;
}

export function createDeskStaff(deps: DeskStaffDeps) {
  const files = filesRepo(deps.meta);

  /** The files a person attaches: their own uploads, held by no record yet. */
  async function ownFiles(userId: string, ids: readonly string[]): Promise<StoredFile[]> {
    const unique = [...new Set(ids)];
    if (unique.length > DESK_FILES_MAX) throw new ValidationFailedError(`At most ${String(DESK_FILES_MAX)} files go with one message.`, { reason: 'DESK_TOO_MANY_FILES' });
    const out: StoredFile[] = [];
    for (const id of unique) {
      const file = await files.findById(id);
      if (file === null || file.deletedAt !== null || file.uploadedBy !== userId) throw new ValidationFailedError('A file to attach is not one you uploaded.', { reason: 'DESK_FILE_NOT_YOURS', file: id });
      if (file.entity !== null) throw new ValidationFailedError('A file to attach belongs to another record already.', { reason: 'DESK_FILE_TAKEN', file: id });
      out.push(file);
    }
    return out;
  }

  /** A row for each attached file, on a message (`files`) or a note (`noteFiles`). */
  async function fileRows(rows: DeskDoorRows, key: 'files' | 'noteFiles', ticketId: string, owner: { column: 'message_id' | 'note_id'; id: string }, list: readonly StoredFile[], at: number): Promise<{ fileId: string; row: Row }[]> {
    const out: { fileId: string; row: Row }[] = [];
    for (const file of list) {
      // An upload passed the server's scan when it came in, or there is no scanner.
      const row = await rows.insert(key, { ticket_id: ticketId, [owner.column]: owner.id, file_id: file.id, name: file.filename, type: file.mime, size: file.sizeBytes, scanned: 'not_scanned', created_at: rows.instant(key, 'created_at', at) });
      out.push({ fileId: file.id, row });
    }
    return out;
  }

  /** Each attached file made its row's, once the row has committed. */
  async function attach(target: DeskPlace, key: 'files' | 'noteFiles', written: readonly { fileId: string; row: Row }[], at: number): Promise<void> {
    const table = target.view.table(target.rule.tables[key]).id;
    for (const { fileId, row } of written) {
      try {
        await files.attach(fileId, { connectionId: target.connectionId, table, pk: { id: row['id'] as string | number }, label: String(row['id']) }, at);
      } catch (error) {
        deps.log?.warn({ err: error, file: fileId }, 'desk: an attached file could not be made its row’s');
      }
    }
  }

  /** What a reply's placeholders are filled with on this ticket. */
  async function placeholders(rows: DeskDoorRows, ticket: Row, agent: Row | null): Promise<Partial<Record<deskCore.DeskPlaceholder, string | null>>> {
    const [settings] = await rows.where('settings', {}, 1);
    return {
      'customer.name': textOf(ticket['name']),
      'ticket.code': textOf(ticket['code']),
      'ticket.subject': textOf(ticket['subject']),
      'agent.name': textOf(agent?.['name']),
      business: textOf(settings?.['business_name']) ?? textOf(settings?.['desk_name']),
    };
  }

  /** Every check a reply passes before a row is written (see the header). */
  async function replyRefusal(target: DeskPlace, ticketId: string): Promise<void> {
    if (!(await deps.mail.sendingOn())) throw new DeskRefusedError(409, 'DESK_SENDING_OFF', 'Mail is not set up, so a reply cannot go. A note still can.');
    const ticket = await workable(deskDoorRows(placeOf(target)), ticketId);
    const email = textOf(ticket['email']);
    if (email === null) throw new DeskRefusedError(409, 'DESK_NO_ADDRESS', 'This ticket has no address to answer.');
    if (await deps.ownAddress(email)) throw new DeskRefusedError(409, 'DESK_OWN_ADDRESS', 'This ticket’s address is one of the desk’s own: a reply would come back in.');
    if (unconfirmedChat(ticket)) throw new DeskRefusedError(409, 'DESK_ADDRESS_UNCONFIRMED', 'This address came from a chat and is not confirmed: ask them to confirm it first. A note still works.');
  }

  async function reply(target: DeskPlace, actor: DeskActor, ticketId: string, input: DeskReplyInput, at: number): Promise<DeskDone<DeskReplied>> {
    const body = input.body.trim();
    if (body === '') throw new ValidationFailedError('A reply has words.', { fields: { body: { code: 'required' } } });
    await replyRefusal(target, ticketId);
    const attached = await ownFiles(actor.userId, input.files);
    const messageId = mintMessageId(await deps.mail.messageDomain(target));
    const messageKey = await deps.keys.messageKey(messageId);
    let written: { fileId: string; row: Row }[] = [];
    const changes: DeskStaffChange[] = [];

    const done = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db): Promise<DeskReplied> => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      if (input.retryKey !== null) {
        const [again] = await rows.where('messages', { retry_key: input.retryKey }, 1);
        if (again !== undefined) {
          if (String(again['ticket_id']) !== ticketId) throw new DeskRefusedError(409, 'DESK_RETRY_KEY_USED', 'That retry key was used for another ticket.');
          return { message: String(again['id']), delivery: String(again['delivery'] ?? 'queued'), again: true };
        }
      }
      const before = await workable(rows, ticketId);
      const state = String(before['state']);
      if (state === 'closed') throw new DeskRefusedError(409, 'DESK_TICKET_CLOSED', 'This request is closed: a reply to it opens a follow-up.');
      if (before['address_state'] === 'pending') throw new DeskRefusedError(409, 'DESK_ADDRESS_PENDING', 'The customer has not confirmed their address yet: nothing goes to it until they do.');
      // A chat's address is only what a stranger typed: no answer goes to it until it is confirmed (a mail's own From may be answered).
      if (unconfirmedChat(before)) throw new DeskRefusedError(409, 'DESK_ADDRESS_UNCONFIRMED', 'This address came from a chat and is not confirmed: ask them to confirm it first. A note still works.');
      const version = wholeOf(before['thread_version'], 0);
      if (version !== input.version) throw new DeskRefusedError(409, 'DESK_NEW_MESSAGE', 'A new message came in while you wrote. Read it, then send again.', { since: version });
      const agent = await agentOf(rows, actor.userId);
      const filled = deskCore.fillPlaceholders(body, await placeholders(rows, before, agent));
      if (filled.missing.length > 0) throw new DeskRefusedError(422, 'DESK_PLACEHOLDER_UNFILLED', 'A placeholder has nothing to fill it on this ticket.', { missing: filled.missing });
      const moves = deskCore.replyMoves(state, input.then);
      const message = await rows.insert('messages', {
        ticket_id: ticketId,
        side: 'agent',
        author_id: textOf(agent?.['id']),
        customer_id: textOf(before['customer_id']),
        body: filled.text,
        source: 'staff',
        message_id: messageId,
        message_id_key: messageKey,
        retry_key: input.retryKey,
        delivery: 'queued',
        then_state: moves.later,
        created_at: rows.instant('messages', 'created_at', at),
      });
      const id = String(message['id']);
      written = await fileRows(rows, 'files', ticketId, { column: 'message_id', id }, attached, at);
      await rows.update('tickets', ticketId, { thread_version: version + 1, updated_at: rows.instant('tickets', 'updated_at', at) });
      if (moves.now !== null) await moveTicketState(place, ticketId, moves.now, { by: actor.userId, why: 'agent-reply', at, data: { message: id } });
      changes.push({ target, before, after: (await rows.byId('tickets', ticketId)) ?? before, verb: 'reply' });
      return { message: id, delivery: 'queued', again: false };
    });
    if (done.again) return { result: done, changes: [], after: null };
    return {
      result: done,
      changes,
      after: async () => {
        await attach(target, 'files', written, at);
        const mailed = await deps.mail.send(target, done.message, at);
        return { ...done, delivery: mailed === 'queued' ? 'sent' : 'failed' };
      },
    };
  }

  async function note(target: DeskPlace, actor: DeskActor, ticketId: string, input: { body: string; files: readonly string[] }, at: number): Promise<DeskDone<{ note: string }>> {
    const body = input.body.trim();
    if (body === '') throw new ValidationFailedError('A note has words.', { fields: { body: { code: 'required' } } });
    const attached = await ownFiles(actor.userId, input.files);
    let written: { fileId: string; row: Row }[] = [];
    const result = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => {
      const rows = deskDoorRows(placeOf(target, db));
      await workable(rows, ticketId);
      const agent = await agentOf(rows, actor.userId);
      const row = await rows.insert('notes', { ticket_id: ticketId, author_id: textOf(agent?.['id']), body, created_at: rows.instant('notes', 'created_at', at) });
      written = await fileRows(rows, 'noteFiles', ticketId, { column: 'note_id', id: String(row['id']) }, attached, at);
      return { note: String(row['id']) };
    });
    return { result, changes: [], after: written.length === 0 ? null : async () => (await attach(target, 'noteFiles', written, at), result) };
  }

  /** One change to one ticket under its name: the verb's work, then the ticket as it stands; `then`, once it has committed. */
  async function change<T>(target: DeskPlace, ticketId: string, verb: string, work: (place: DeskDoorPlace, rows: DeskDoorRows, ticket: Row) => Promise<T>, then?: (result: T) => Promise<void>): Promise<DeskDone<T>> {
    const changes: DeskStaffChange[] = [];
    const result = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      const before = await workable(rows, ticketId);
      const out = await work(place, rows, before);
      const after = (await rows.byId('tickets', ticketId)) ?? before;
      if (JSON.stringify(after) !== JSON.stringify(before)) changes.push({ target, before, after, verb });
      return out;
    });
    return { result, changes, after: then === undefined || changes.length === 0 ? null : async () => (await then(result), result) };
  }

  function state(target: DeskPlace, actor: DeskActor, ticketId: string, to: string, at: number): Promise<DeskDone<{ state: string }>> {
    if (!deskCore.isHandState(to)) throw new ValidationFailedError('A person sets Open, Waiting, On hold or Solved.', { reason: 'DESK_NOT_A_HAND_STATE', fields: { state: { code: 'invalid' } } });
    return change(target, ticketId, 'state', async (place, _rows, ticket) => {
      if (ticket['address_state'] === 'pending' && to !== 'solved') throw new DeskRefusedError(409, 'DESK_ADDRESS_PENDING', 'This request waits for its address to be confirmed.');
      await moveTicketState(place, ticketId, to, { by: actor.userId, why: 'agent', at });
      return { state: to };
    }, async () => {
      // Solved by a person: the customer is told, and that a reply opens it again.
      if (to === 'solved') await tellSafely({ target, ticketId, at, kind: 'solved' });
    });
  }

  /** The live rounds of a ticket held to its new priority's targets from `at`: counted so far under the old. */
  async function retarget(place: DeskDoorPlace, rows: DeskDoorRows, ticket: Row, priority: string, at: number): Promise<void> {
    const [target] = await rows.where('targets', { priority }, 1);
    const calendar = await calendarFor(place, textOf(ticket['team_id']));
    const clocks = clocksOf(place);
    const rounds = await readRounds(clocks, String(ticket['id']));
    for (const row of rounds) {
      if (row.state.stoppedAt !== null || row.state.basis !== 'business' || target === undefined) continue;
      const minutes = wholeOf(target[row.name === 'first' ? 'first_min' : row.name === 'next' ? 'next_min' : 'resolution_min'], 0);
      if (minutes <= 0 || minutes === row.state.target) continue;
      const counted = deskCore.checkpoint(calendar, row.state, at);
      const missAt = counted.missAt ?? (counted.used > minutes ? deskCore.onMinute(at) : null);
      await saveRound(clocks, { ...row, state: { ...counted, target: minutes, missAt } });
    }
    await stampTicket(clocks, String(ticket['id']), calendar);
  }

  function priority(target: DeskPlace, actor: DeskActor, ticketId: string, to: string, at: number): Promise<DeskDone<{ priority: string }>> {
    if (!(deskCore.DESK_PRIORITIES as readonly string[]).includes(to)) throw new ValidationFailedError('A priority is urgent, high, normal or low.', { fields: { priority: { code: 'invalid' } } });
    return change(target, ticketId, 'priority', async (place, rows, ticket) => {
      const from = textOf(ticket['priority']);
      if (from === to) return { priority: to };
      const rank = { urgent: 0, high: 1, normal: 2, low: 3 }[to as 'urgent'];
      await rows.update('tickets', ticketId, { priority: to, priority_rank: rank, updated_at: rows.instant('tickets', 'updated_at', at) });
      await history(rows, ticketId, 'priority', { from, to }, at, actor.userId);
      await retarget(place, rows, { ...ticket, priority: to }, to, at);
      return { priority: to };
    });
  }

  /** Whether an agent is in a team (a ticket with no team takes anyone). */
  async function inTeam(rows: DeskDoorRows, team: string | null, agentId: string): Promise<boolean> {
    if (team === null) return true;
    return (await rows.where('teamMembers', { team_id: team, agent_id: agentId }, 1)).length > 0;
  }

  function assign(target: DeskPlace, actor: DeskActor, ticketId: string, to: string | null, at: number): Promise<DeskDone<{ assignee: string | null }>> {
    // Whether the person gave it to themself: known once their agents row is read.
    let took = false;
    return change(target, ticketId, 'assign', async (_place, rows, ticket) => {
      const own = await agentOf(rows, actor.userId);
      const ownId = textOf(own?.['id']);
      const current = textOf(ticket['assignee_id']);
      const taking = to !== null && to === ownId;
      took = taking;
      // Taking one nobody has and letting go of one's own are one's own to do; taking a colleague's, and any other assignment, the assign right's.
      const takingFree = taking && (current === null || current === ownId);
      const lettingGo = to === null && current !== null && current === ownId;
      if (!actor.canAssign && taking && !takingFree) throw new DeskRefusedError(409, 'DESK_ASSIGN_RIGHT', 'This ticket is a colleague’s: only a person who may assign tickets takes it from them.');
      if (!actor.canAssign && !takingFree && !lettingGo) throw new DeskRefusedError(409, 'DESK_ASSIGN_RIGHT', 'Only a person who may assign tickets gives one to somebody else.');
      if (to === current) return { assignee: to };
      if (to !== null) {
        const agent = await rows.byId('agents', to);
        if (agent === null || (agent['active'] !== undefined && agent['active'] !== null && !flagOf(agent['active']))) throw new DeskRefusedError(422, 'DESK_NOT_AN_AGENT', 'That person does not work the desk.');
        if (!(await inTeam(rows, textOf(ticket['team_id']), to))) throw new DeskRefusedError(422, 'DESK_NOT_IN_TEAM', 'That person is not in this ticket’s team.');
      }
      await rows.update('tickets', ticketId, { assignee_id: to, assigned_at: to === null ? null : rows.instant('tickets', 'assigned_at', at), updated_at: rows.instant('tickets', 'updated_at', at) });
      await history(rows, ticketId, 'assigned', { from: current, to, by: taking ? 'take' : 'agent' }, at, actor.userId);
      return { assignee: to };
    }, async ({ assignee }) => {
      // Given to somebody by somebody else: they are told. Taking one tells nobody.
      if (assignee !== null && !took) await tellAssigned({ target, ticketId, agentId: assignee, byUserId: actor.userId, at });
    });
  }

  function team(target: DeskPlace, actor: DeskActor, ticketId: string, to: string | null, at: number): Promise<DeskDone<{ team: string | null }>> {
    return change(target, ticketId, 'team', async (place, rows, ticket) => {
      const from = textOf(ticket['team_id']);
      if (from === to) return { team: to };
      // A move to another team can put the ticket out of everyone's reach who works it now: the assign right's.
      if (!actor.canAssign) throw new DeskRefusedError(409, 'DESK_ASSIGN_RIGHT', 'Only a person who may assign tickets moves one to another team.');
      if (to !== null && (await rows.byId('teams', to)) === null) throw new DeskRefusedError(422, 'DESK_NO_SUCH_TEAM', 'That team is not there.');
      const assignee = textOf(ticket['assignee_id']);
      const keeps = assignee !== null && (await inTeam(rows, to, assignee));
      // Counted so far on the old team's hours; from now on the new team's.
      const clocks = clocksOf(place);
      const old = await calendarFor(place, from);
      for (const row of await readRounds(clocks, ticketId)) {
        if (row.state.stoppedAt !== null || row.state.runningSince === null || row.state.basis !== 'business') continue;
        await saveRound(clocks, { ...row, team: to, state: deskCore.checkpoint(old, row.state, at) } satisfies DeskClockRow);
      }
      await rows.update('tickets', ticketId, { team_id: to, ...(keeps || assignee === null ? {} : { assignee_id: null }), updated_at: rows.instant('tickets', 'updated_at', at) });
      await history(rows, ticketId, 'team', { from, to }, at, actor.userId);
      if (!keeps && assignee !== null) await history(rows, ticketId, 'assigned', { from: assignee, to: null, why: 'team' }, at, actor.userId);
      await stampTicket(clocks, ticketId, await calendarFor(place, to));
      return { team: to };
    });
  }

  function tags(target: DeskPlace, actor: DeskActor, ticketId: string, input: { add: readonly string[]; remove: readonly string[] }, at: number): Promise<DeskDone<{ tags: string[] }>> {
    return change(target, ticketId, 'tags', async (place, rows) => {
      const added: string[] = [];
      const removed: string[] = [];
      for (const tag of new Set(input.add)) {
        if ((await rows.byId('tags', tag)) === null) throw new DeskRefusedError(422, 'DESK_NO_SUCH_TAG', 'That tag is not there.', { tag });
        if ((await rows.where('ticketTags', { ticket_id: ticketId, tag_id: tag }, 1)).length > 0) continue;
        await rows.insert('ticketTags', { ticket_id: ticketId, tag_id: tag });
        added.push(tag);
      }
      for (const tag of new Set(input.remove)) {
        if ((await rows.where('ticketTags', { ticket_id: ticketId, tag_id: tag }, 1)).length === 0) continue;
        await rows.remove('ticketTags', { ticket_id: ticketId, tag_id: tag });
        removed.push(tag);
      }
      if (added.length + removed.length > 0) {
        await history(rows, ticketId, 'tagged', { added, removed, by: 'agent' }, at, actor.userId);
        await rows.update('tickets', ticketId, { updated_at: rows.instant('tickets', 'updated_at', at) });
      }
      return { tags: (await rows.where('ticketTags', { ticket_id: ticketId }, 200)).map((row) => String(row['tag_id'])) };
    });
  }

  async function resend(target: DeskPlace, actor: DeskActor, ticketId: string, messageRowId: string, at: number): Promise<DeskDone<DeskReplied>> {
    await replyRefusal(target, ticketId);
    const outside = deskDoorRows(placeOf(target));
    const message = await outside.byId('messages', messageRowId);
    if (message === null || String(message['ticket_id']) !== ticketId || message['side'] !== 'agent') throw new NotFoundError('That reply is not on this ticket.');
    const delivery = String(message['delivery'] ?? '');
    if (!['failed', 'bounced', 'suppressed'].includes(delivery)) throw new DeskRefusedError(409, 'DESK_NOT_UNDELIVERED', 'Only a reply that did not get through is sent again.', { delivery });
    const moved = await deps.mail.again(target, messageRowId, at);
    if (!moved) throw new DeskRefusedError(409, 'DESK_NOT_UNDELIVERED', 'Only a reply that did not get through is sent again.', { delivery });
    const mailed = await deps.mail.send(target, messageRowId, at);
    return { result: { message: messageRowId, delivery: mailed === 'queued' ? 'sent' : 'failed', again: false }, changes: [], after: null };
  }

  /**
   * A reply's delivery moved (see the header): its clocks, and its kept state
   * once the relay took it. In the delivery's transaction.
   */
  const changed: DeskDeliveryChanged = async ({ target, message, delivery, latest, at }) => {
    if (!latest || (delivery !== 'accepted' && !deskCore.isUndelivered(delivery))) return null;
    const place = placeOf(target);
    const rows = deskDoorRows(place);
    const row = await rows.byId('messages', message.id);
    const before = await rows.byId('tickets', message.ticketId);
    if (row === null || before === null) return null;
    const ticketId = message.ticketId;
    const repliedAt = instantOf(row['created_at']) ?? at;
    const later = (await rows.where('messages', { ticket_id: ticketId, side: 'customer' }, 2000)).map((one) => instantOf(one['created_at']) ?? 0).filter((when) => when > repliedAt);
    let solvedNow = false;
    const customerSince = later.length > 0;
    const clocks = clocksOf(place);
    const calendar = await calendarFor(place, textOf(before['team_id']));
    const rounds = await readRounds(clocks, ticketId);
    const reply = rounds.find((one) => (one.name === 'first' || one.name === 'next') && one.state.stoppedAt === null);
    if (delivery === 'accepted') {
      // Answered when it was written: the relay taking it only proves it went.
      if (reply !== undefined) await saveRound(clocks, { ...reply, state: deskCore.stopRound(calendar, reply.state, repliedAt) });
      const current = (await rows.byId('tickets', ticketId)) ?? before;
      const move = deskCore.laterMove({ state: String(current['state']), later: textOf(row['then_state']), customerSince });
      if (move !== null) await moveTicketState(place, ticketId, move, { by: null, why: 'reply-sent', at, data: { message: message.id } });
      solvedNow = move === 'solved';
      // The customer wrote again before it went: they wait for the next answer from then.
      if (customerSince) await startRounds(place, (await rows.byId('tickets', ticketId)) ?? current, ['next'], Math.min(...later));
      else await stampTicket(clocks, ticketId, calendar);
    } else if (reply !== undefined) {
      // Never reached them: this round does not count, and the wait it measured runs on in a new one.
      await saveRound(clocks, { ...reply, state: deskCore.voidRound(calendar, reply.state, at) });
      const next = rounds.filter((one) => one.name === reply.name).reduce((top, one) => Math.max(top, one.round), 0) + 1;
      await saveRound(clocks, { ...reply, id: null, round: next, state: deskCore.startRound(reply.state.basis, reply.state.target, reply.startedAt) });
      await stampTicket(clocks, ticketId, calendar);
    } else {
      // Taken by the relay and stopped already, then back: the customer waits again from now.
      await startRounds(place, (await rows.byId('tickets', ticketId)) ?? before, ['next'], at);
    }
    const after = (await rows.byId('tickets', ticketId)) ?? before;
    if (JSON.stringify(after) === JSON.stringify(before)) return null;
    const desk = target as DeskPlace;
    return async () => {
      await announceOne({ target: desk, before, after, verb: 'delivery' });
      // The reply set it solved once it went: the customer is told so, as when a person sets it.
      if (solvedNow) await tellSafely({ target: desk, ticketId, at, kind: 'solved' });
    };
  };

  let announceOne: (change: DeskStaffChange) => Promise<void> = async () => undefined;

  /**
   * Solved requests closed once the desk's `close_after_days` have passed
   * since they were solved: a timed move is refused on a desk table, so the
   * desk's own sweep does it. Answers how many.
   */
  async function closeSolved(target: DeskPlace, at: number): Promise<number> {
    const outside = deskDoorRows(placeOf(target));
    const [settings] = await outside.where('settings', {}, 1);
    const days = wholeOf(settings?.['close_after_days'], CLOSE_AFTER_DAYS);
    const due = outside.instant('tickets', 'solved_at', at - Math.max(1, days) * DAY_MS);
    const { db } = target;
    const ref = (column: string) => db.dynamic.ref(column);
    let closed = 0;
    let afterId: unknown = null;
    for (;;) {
      let query = db.selectFrom(target.tickets.id as never).select(ref('id') as never).where(ref('state'), '=', 'solved' as never).where(ref('solved_at'), '<=', due as never);
      if (afterId !== null) query = query.where(ref('id'), '>', afterId as never);
      const page = (await query.orderBy(ref('id')).limit(200).execute()) as Row[];
      if (page.length === 0) break;
      afterId = page[page.length - 1]!['id'];
      for (const found of page) {
        const id = String(found['id']);
        const done = await byItself(deps.meta, placeOf(target), id, async (trx) => {
          const place = placeOf(target, trx);
          const ticket = await deskDoorRows(place).byId('tickets', id);
          const solvedAt = instantOf(ticket?.['solved_at']);
          // Reopened meanwhile, or solved again since: not due.
          if (ticket === null || ticket['state'] !== 'solved' || solvedAt === null || solvedAt > at - days * DAY_MS) return null;
          const moved = await moveTicketState(place, id, 'closed', { by: null, why: 'closed-after', at, data: { days } });
          return moved.moved ? { target, before: moved.before, after: moved.after, verb: 'close' } : null;
        });
        if (done !== null) {
          closed += 1;
          await announceOne(done).catch((error: unknown) => deps.log?.warn({ err: error, ticket: id }, 'desk: a closed ticket could not be announced'));
        }
      }
    }
    return closed;
  }

  /** The desk's replies left `queued` past {@link DESK_QUEUED_STALE_MS} handed to the mail queue again, with their own Message-IDs. */
  async function sweepQueued(target: DeskPlace, at: number): Promise<number> {
    const outside = deskDoorRows(placeOf(target));
    let handed = 0;
    for (const row of await outside.where('messages', { delivery: 'queued' }, 500)) {
      if (row['side'] !== 'agent' && row['side'] !== 'system') continue;
      if ((instantOf(row['created_at']) ?? at) > at - DESK_QUEUED_STALE_MS) continue;
      try {
        const sent = await handedOver(deps.meta, placeOf(target), String(row['ticket_id']), () => deps.mail.send(target, String(row['id']), at));
        if (sent !== 'gone' && sent !== 'held') handed += 1;
      } catch (error) {
        deps.log?.warn({ err: error, message: row['id'] }, 'desk: a queued reply could not be handed over again');
      }
    }
    return handed;
  }

  /**
   * The desk's own mail to a ticket's customer (`DeskOwnMail`): a message of
   * the desk's on the ticket, with a Message-ID of its own, so an answer to it
   * comes back to the request.
   *  - `received`  a new request acknowledged (joined to the intake);
   *  - `follow-up` their mail about a closed request opened a new one;
   *  - `solved`    a person, or a reply once it went, set it solved;
   *  - `survey`    the one question, a day after it was solved.
   * Each goes once (its retry key; a request solved again is told again).
   * Nothing goes while mail is off, to an address that waits on its confirm
   * (the confirm mail is the answer then) or is the desk's own, on a ticket
   * merged away or marked as spam; the question only to a proved address,
   * since it carries the request's page.
   */
  async function acknowledge(input: { target: DeskPlace; ticketId: string; at: number; kind?: DeskOwnMail | undefined }): Promise<boolean> {
    const { target, ticketId, at } = input;
    const kind = input.kind ?? 'received';
    if (!(await deps.mail.sendingOn())) return false;
    const outside = deskDoorRows(placeOf(target));
    const ticket = await outside.byId('tickets', ticketId);
    const email = textOf(ticket?.['email']);
    if (ticket === null || email === null || ticket['address_state'] === 'pending' || (await deps.ownAddress(email))) return false;
    if (textOf(ticket['merged_into']) !== null || textOf(ticket['spam_at']) !== null) return false;
    if ((kind === 'solved' || kind === 'survey') && ticket['state'] !== 'solved') return false;
    if (kind === 'survey' && (ticket['address_state'] !== 'confirmed' || flagOf(ticket['link_stopped']))) return false;
    const once = deskOwnMailKey(kind, ticketId, instantOf(ticket['solved_at']));
    const messageId = mintMessageId(await deps.mail.messageDomain(target));
    const messageKey = await deps.keys.messageKey(messageId);
    const words = await deps.mail.ownWords(kind, textOf(ticket['language']));
    const written = await byItself(deps.meta, placeOf(target), ticketId, async (db) => {
      const rows = deskDoorRows(placeOf(target, db));
      if ((await rows.where('messages', { retry_key: once }, 1)).length > 0) return null;
      const row = await rows.insert('messages', { ticket_id: ticketId, side: 'system', customer_id: textOf(ticket['customer_id']), body: words, source: 'staff', message_id: messageId, message_id_key: messageKey, retry_key: once, delivery: 'queued', created_at: rows.instant('messages', 'created_at', at) });
      return String(row['id']);
    });
    if (written === null) return false;
    return (await handedOver(deps.meta, placeOf(target), ticketId, () => deps.mail.send(target, written, at))) === 'queued';
  }

  /** The same, after a verb has committed: a mail that cannot be written never fails the verb that asked for it. */
  async function tellSafely(input: { target: DeskPlace; ticketId: string; at: number; kind: DeskOwnMail }): Promise<void> {
    try {
      await acknowledge(input);
    } catch (error) {
      deps.log?.warn({ err: error, ticket: input.ticketId, kind: input.kind }, 'desk: a mail to the customer could not be written');
    }
  }

  /** A person told a ticket is theirs now: never what fails the verb that gave it. */
  async function tellAssigned(input: Parameters<DeskAssignedNotice>[0]): Promise<void> {
    if (assignedNotice === null) return;
    try {
      await assignedNotice(input);
    } catch (error) {
      deps.log?.warn({ err: error, ticket: input.ticketId }, 'desk: an assignee could not be told');
    }
  }

  /**
   * "Did we help?", once, to each request solved a day ago and solved still,
   * on a desk whose ratings are on (`ratings_on` of its settings: a desk with
   * no such switch asks nobody), when nobody rated it yet. Answers how many.
   */
  async function askSurveys(target: DeskPlace, at: number): Promise<number> {
    const outside = deskDoorRows(placeOf(target));
    const [settings] = await outside.where('settings', {}, 1);
    if (settings === undefined || !outside.has('settings', 'ratings_on') || !flagOf(settings['ratings_on'])) return 0;
    const due = outside.instant('tickets', 'solved_at', at - DESK_SURVEY_AFTER_MS);
    const since = outside.instant('tickets', 'solved_at', at - DESK_SURVEY_WITHIN_MS);
    const { db } = target;
    const ref = (column: string) => db.dynamic.ref(column);
    let asked = 0;
    let afterId: unknown = null;
    for (;;) {
      let query = db
        .selectFrom(target.tickets.id as never)
        .select(ref('id') as never)
        .where(ref('state'), '=', 'solved' as never)
        .where(ref('solved_at'), '<=', due as never)
        .where(ref('solved_at'), '>', since as never);
      if (afterId !== null) query = query.where(ref('id'), '>', afterId as never);
      const page = (await query.orderBy(ref('id')).limit(200).execute()) as Row[];
      if (page.length === 0) break;
      afterId = page[page.length - 1]!['id'];
      for (const found of page) {
        const id = String(found['id']);
        if ((await outside.where('ratings', { ticket_id: id }, 1)).length > 0) continue;
        if ((await outside.where('messages', { retry_key: deskOwnMailKey('survey', id, null) }, 1)).length > 0) continue;
        try {
          if (await acknowledge({ target, ticketId: id, at, kind: 'survey' })) asked += 1;
        } catch (error) {
          deps.log?.warn({ err: error, ticket: id }, 'desk: a request’s question could not be sent');
        }
      }
    }
    return asked;
  }

  let assignedNotice: DeskAssignedNotice | null = null;

  return {
    reply,
    note,
    acknowledge,
    askSurveys,
    /** Who tells a person a ticket is theirs (the desk's notices, joined once they are made). */
    joinAssigned(notice: DeskAssignedNotice): void {
      assignedNotice = notice;
    },
    state,
    priority,
    assign,
    team,
    tags,
    resend,
    changed,
    closeSolved,
    sweepQueued,
    agentOf: (target: DeskTarget, userId: string) => agentOf(deskDoorRows(placeOf(target)), userId),
    placeholders: (target: DeskTarget, ticket: Row, agent: Row | null) => placeholders(deskDoorRows(placeOf(target)), ticket, agent),
    /** The announcement of a change the desk made with nobody's request (a delivery, a sweep). */
    joinAnnounce(next: (change: DeskStaffChange) => Promise<void>) {
      announceOne = next;
    },
  };
}

export type DeskStaff = ReturnType<typeof createDeskStaff>;
