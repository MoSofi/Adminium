// SPDX-License-Identifier: MIT
/**
 * SPAM, AND THE SENDERS ALWAYS LET THROUGH. Nothing is ever deleted: a ticket
 * marked as spam waits under held mail, as any held mail does, until a person
 * who may release mail lets it back in or blocks it for good.
 *
 *   mark      a ticket out of every queue, figure and next-person count
 *             (`spam_at`), listed under held mail with the reason `spam`. Its
 *             running clocks are void, so a spammer's request counts as no
 *             wait; no notice and no mail goes to anybody, the customer least.
 *             Anyone who reaches the ticket marks it. With the release right
 *             the mark is the sender's too: their later mail, to any of the
 *             desk's inboxes, is held as `spam` (`threadDecision`) and tells
 *             nobody, and a place they had on the always-allowed list is
 *             taken back. Without it, the mark is that ticket's alone
 *   unmark    "Not spam" (the release right): back in the queue as it was.
 *             The clocks the mark made void run on from where they stood, in
 *             new rounds: the customer was waiting all along. With `always`,
 *             its sender is always let through from now on
 *   allowed   the senders let always through, and taking one off the list
 *
 * "Always allow" lifts the spam hold alone. A mail held because nothing proves
 * who sent it (a failed sender check, another address, a Cc) is held the same
 * after it: an address on a list proves nothing about who wrote.
 *
 * The rule is the held row itself, kept `allowed`: it lives with the desk's own
 * mail, per desk, and an erase of the address takes it with the row. Marking
 * the sender as spam again takes their `allowed` rows back first.
 *
 * A sender is their mailbox (`markMailboxOf`): every row of a spam hold keeps
 * the mailbox's digest in `address_key`, so `seller+2@` and Gmail's
 * `s.eller@` are the seller still. A ticket marked by someone without the
 * release right keeps none: it marks no sender.
 */
import { deskCore } from '@adminium/manifest';

import { withNamedLocks } from '../crud/capacity/locks.js';
import type { Row } from '../crud/mask.js';
import { instantOf } from '../crud/states.js';
import { NotFoundError } from '../errors.js';
import { calendarOf, hoursOfTeam, readRounds, saveRound, stampTicket, type DeskClockPlace, type DeskClockRow } from './clocks.js';
import { deskDoorRows, textOf, type DeskDoorPlace, type DeskDoorRows } from './door-rows.js';
import { DeskHeldDecidedError } from './intake.js';
import { senderLock, ticketLock } from './locks.js';
import { senderMarkKey, senderMarkKeys, type DeskMailKeys } from './mail/keys.js';
import type { DeskTarget } from './mail/rows.js';
import { DeskRefusedError, workable, type DeskActor, type DeskDone, type DeskPlace, type DeskStaffChange } from './staff.js';

export interface DeskSpamDeps {
  keys: Pick<DeskMailKeys, 'addressKey' | 'addressKeys'>;
}

/** Who marks: with `mayRelease` answering true (the desk's release right), the mark is the sender's as well as the ticket's. */
export type DeskSpamActor = DeskActor & { mayRelease?: (() => Promise<boolean>) | undefined };

/** A sender always let through, as the release screen lists one. */
export interface DeskAllowedLine {
  id: string;
  address: string | null;
  ticket: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
}

const placeOf = (target: DeskTarget, db = target.db): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db, dialect: target.dialect });
const clocksOf = (place: DeskDoorPlace): DeskClockPlace => ({ view: place.view, rule: place.rule, db: place.db, dialect: place.dialect });

/** A line of a ticket's history. */
const history = (rows: DeskDoorRows, ticketId: string, kind: string, data: Row, at: number, by: string | null) =>
  rows.insert('events', { ticket_id: ticketId, kind, by_user_id: by, data, at: rows.instant('events', 'at', at) });

/** A text cut to its column's length. */
function capped(rows: DeskDoorRows, column: string, value: string | null): string | null {
  if (value === null) return null;
  const max = rows.table('held').table.columns.find((one) => one.name === column)?.maxLength ?? null;
  return max !== null && value.length > max ? value.slice(0, max) : value;
}

async function calendarFor(place: DeskDoorPlace, team: string | null) {
  const clocks = clocksOf(place);
  return (await calendarOf(clocks, await hoursOfTeam(clocks, team))).calendar;
}

/** A held row that is a ticket marked as spam (not a mail held at the door): it names its ticket and no mail. */
export const isMarkedTicket = (row: Row): boolean => row['reason'] === 'spam' && textOf(row['ticket_id']) !== null && textOf(row['inbound_event']) === null;

export function createDeskSpam(deps: DeskSpamDeps) {
  async function mark(target: DeskPlace, actor: DeskSpamActor, ticketId: string, at: number): Promise<DeskDone<{ held: string; sender: boolean }>> {
    const outside = deskDoorRows(placeOf(target));
    const found = await outside.byId('tickets', ticketId);
    if (found === null) throw new NotFoundError('Ticket not found.');
    const email = textOf(found['email']);
    // The sender's mark, and taking back an always-allow, are the release right's: anyone else marks this ticket alone.
    const senderWide = email !== null && (await actor.mayRelease?.()) === true;
    const addressKey = senderWide ? await senderMarkKey(deps.keys, email) : null;
    const allowedKeys = senderWide ? await senderMarkKeys(deps.keys, email) : [];
    const changes: DeskStaffChange[] = [];
    const held = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId), ...(addressKey === null ? [] : [senderLock(target.connectionId, addressKey)])], async (db) => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      const before = await workable(rows, ticketId);
      // What a person reads under held mail: the customer's first words, as they came.
      const [first] = await rows.where('messages', { ticket_id: ticketId, side: 'customer' }, 1);
      const body = textOf(first?.['body']) ?? textOf(before['body']) ?? '';
      const row = await rows.insert('held', {
        inbox_id: textOf(before['inbox_id']),
        ticket_id: ticketId,
        reason: 'spam',
        address: capped(rows, 'address', textOf(before['email']) ?? ''),
        address_key: addressKey,
        subject: capped(rows, 'subject', textOf(before['subject'])),
        body,
        received_at: rows.instant('held', 'received_at', at),
        state: 'held',
      });
      // Marking a sender as spam again takes back their place on the always-allowed list.
      let disallowed = 0;
      for (const key of allowedKeys) {
        for (const allowed of await rows.where('held', { address_key: key, state: 'allowed' }, 200)) {
          await rows.update('held', String(allowed['id']), { state: 'released' });
          disallowed += 1;
        }
      }
      // A spammer's wait counts for nothing: the running clocks stop as void, and Not spam runs them on.
      const clocks = clocksOf(place);
      const calendar = await calendarFor(place, textOf(before['team_id']));
      for (const round of await readRounds(clocks, ticketId)) {
        if (round.state.stoppedAt === null) await saveRound(clocks, { ...round, state: deskCore.voidRound(calendar, round.state, at) });
      }
      await rows.update('tickets', ticketId, { spam_at: rows.instant('tickets', 'spam_at', at), updated_at: rows.instant('tickets', 'updated_at', at) });
      await stampTicket(clocks, ticketId, calendar);
      const id = String(row['id']);
      await history(rows, ticketId, 'held', { held: id, reason: 'spam', by: 'agent', sender: senderWide, ...(disallowed > 0 ? { disallowed } : {}) }, at, actor.userId);
      changes.push({ target, before, after: (await rows.byId('tickets', ticketId)) ?? before, verb: 'spam' });
      return id;
    });
    return { result: { held, sender: senderWide }, changes, after: null };
  }

  /**
   * "Not spam": the ticket back in the queue, and its held row decided. `heldId`
   * names the row when the release screen asks; otherwise the ticket's waiting one.
   */
  async function unmark(target: DeskPlace, actor: DeskActor, ticketId: string, input: { always: boolean; heldId?: string | null | undefined }, at: number): Promise<DeskDone<{ ticketId: string; held: string; allowed: boolean }>> {
    const changes: DeskStaffChange[] = [];
    const result = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      const before = await rows.byId('tickets', ticketId);
      if (before === null) throw new NotFoundError('Ticket not found.');
      const spamAt = instantOf(before['spam_at']);
      if (spamAt === null) throw new DeskRefusedError(409, 'DESK_TICKET_NOT_SPAM', 'This ticket is not marked as spam.');
      const marks = (await rows.where('held', { ticket_id: ticketId, reason: 'spam' }, 50)).filter(isMarkedTicket);
      const held = input.heldId === null || input.heldId === undefined ? (marks.find((one) => one['state'] === 'held') ?? marks[marks.length - 1]) : marks.find((one) => String(one['id']) === input.heldId);
      if (held === undefined) throw new NotFoundError('That held mail is not there.');
      // Blocked is for good: nothing lets that ticket back in.
      if (held['state'] !== 'held') throw new DeskHeldDecidedError(String(held['state']));

      // The clocks the mark made void run on, each in a new round, from where it stood: the customer was waiting all along.
      const clocks = clocksOf(place);
      const calendar = await calendarFor(place, textOf(before['team_id']));
      const rounds = await readRounds(clocks, ticketId);
      // MySQL keeps whole seconds and rounds half a second up, into the next minute at a minute's end: a whole second may be up to half a second late.
      const since = deskCore.onMinute(spamAt % 1000 === 0 ? spamAt - 500 : spamAt);
      const paused = before['state'] === 'waiting';
      for (const name of ['first', 'next', 'resolution'] as const) {
        const own = rounds.filter((one) => one.name === name);
        if (own.some((one) => one.state.stoppedAt === null)) continue;
        const last = own.reduce<DeskClockRow | null>((top, one) => (top === null || one.round > top.round ? one : top), null);
        if (last === null || last.state.outcome !== 'void' || last.state.stoppedAt === null || last.state.stoppedAt < since) continue;
        const running = !(paused && last.state.basis === 'business');
        const state = { ...last.state, stoppedAt: null, outcome: null, runningSince: running ? last.state.stoppedAt : null };
        await saveRound(clocks, { ...last, id: null, round: last.round + 1, calendarVersion: null, state: deskCore.checkpoint(calendar, state, at) });
      }
      await rows.update('tickets', ticketId, { spam_at: null, updated_at: rows.instant('tickets', 'updated_at', at) });
      await stampTicket(clocks, ticketId, calendar);
      const heldId = String(held['id']);
      await rows.update('held', heldId, { state: input.always ? 'allowed' : 'released', decided_by: actor.userId, decided_at: rows.instant('held', 'decided_at', at) });
      await history(rows, ticketId, 'released', { held: heldId, as: 'ticket', reason: 'spam', ...(input.always ? { allowed: true } : {}) }, at, actor.userId);
      changes.push({ target, before, after: (await rows.byId('tickets', ticketId)) ?? before, verb: 'not-spam' });
      return { ticketId, held: heldId, allowed: input.always };
    });
    return { result, changes, after: null };
  }

  /** The senders always let through, newest first, as a person who reaches `reaches` sees them. */
  async function allowed(target: DeskPlace, reaches: (ticketId: string) => Promise<boolean>, limit: number): Promise<{ lines: DeskAllowedLine[]; count: number }> {
    const rows = await deskDoorRows(placeOf(target)).where('held', { state: 'allowed' }, 2000);
    const seen: Row[] = [];
    for (const row of rows) {
      const ticket = textOf(row['ticket_id']);
      if (ticket === null || (await reaches(ticket))) seen.push(row);
    }
    seen.sort((a, b) => (instantOf(b['decided_at']) ?? 0) - (instantOf(a['decided_at']) ?? 0));
    const lines = seen.slice(0, limit).map((row) => {
      const decided = instantOf(row['decided_at']);
      return { id: String(row['id']), address: textOf(row['address']), ticket: textOf(row['ticket_id']), decidedBy: textOf(row['decided_by']), decidedAt: decided === null ? null : new Date(decided).toISOString() };
    });
    return { lines, count: seen.length };
  }

  /** A sender off the always-allowed list: their next mail is held as spam again while a mark of theirs stands. */
  async function disallow(target: DeskPlace, actor: DeskActor, heldId: string, reaches: (ticketId: string) => Promise<boolean>, at: number): Promise<void> {
    const outside = deskDoorRows(placeOf(target));
    const row = await outside.byId('held', heldId);
    const ticket = row === null ? null : textOf(row['ticket_id']);
    if (row === null || row['state'] !== 'allowed' || (ticket !== null && !(await reaches(ticket)))) throw new NotFoundError('That sender is not on the always-allowed list.');
    await withNamedLocks(target, [senderLock(target.connectionId, textOf(row['address_key']) ?? heldId)], async (db) => {
      const rows = deskDoorRows(placeOf(target, db));
      const again = await rows.byId('held', heldId);
      if (again === null || again['state'] !== 'allowed') throw new NotFoundError('That sender is not on the always-allowed list.');
      await rows.update('held', heldId, { state: 'released', decided_by: actor.userId, decided_at: rows.instant('held', 'decided_at', at) });
    });
  }

  return { mark, unmark, allowed, disallow };
}

export type DeskSpam = ReturnType<typeof createDeskSpam>;
