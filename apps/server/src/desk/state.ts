// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TICKET'S STATE, MOVED BY THE DOOR, and its clocks with it. Every move a
 * ticket makes goes through {@link moveTicketState}: a customer's reply (from
 * the intake), a reply that never reached the customer (delivery), and the
 * staff verbs that follow. In its caller's transaction, under its caller's
 * ticket lock:
 *
 *  - only one of the desk's fixed moves (`DESK_MOVES`); any other is refused;
 *  - the state the customer sees with it (On hold reads as Open), and when it
 *    was solved and closed;
 *  - one line of history;
 *  - its clocks: Waiting on the customer pauses every running round, and
 *    leaving Waiting runs them on; Solved and Closed stop them; a reopened
 *    request runs a new resolution round. The ticket's stamps are written
 *    again from its rounds.
 *
 * What a move is announced as (live screens, rules, the audit) is the
 * caller's to do once its transaction has committed: it is handed the row as
 * it was and as it is.
 */
import { DESK_MOVES, DESK_STATES, deskCore, type DeskState } from '@adminium/manifest';

import type { Row } from '../crud/mask.js';
import { instantOf } from '../crud/states.js';
import { AppError } from '../errors.js';
import { calendarOf, hoursOfTeam, readRounds, saveRound, stampTicket, type DeskClockName, type DeskClockPlace, type DeskClockRow } from './clocks.js';
import { deskDoorRows, textOf, type DeskDoorPlace } from './door-rows.js';

/** A move the desk does not make. */
export class DeskMoveRefusedError extends AppError {
  constructor(from: string, to: string) {
    super(409, 'DESK_MOVE_REFUSED', `A ticket does not move from ${from} to ${to}.`, { from, to });
  }
}

const isState = (value: string): value is DeskState => (DESK_STATES as readonly string[]).includes(value);
/** What the customer sees a state as. */
export const customerStateOf = (state: DeskState): string => (state === 'on_hold' ? 'open' : state);

const placeOfClocks = (place: DeskDoorPlace): DeskClockPlace => ({ view: place.view, rule: place.rule, db: place.db, dialect: place.dialect });

/** The calendar a ticket's rounds count on: its team's hours, or the desk's first. */
async function calendarOfTicket(place: DeskDoorPlace, ticket: Row): Promise<deskCore.WorkingCalendar> {
  const clocks = placeOfClocks(place);
  return (await calendarOf(clocks, await hoursOfTeam(clocks, textOf(ticket['team_id'])))).calendar;
}

/** What a new round of a clock is held to: the target for the ticket's priority, a data-protection request's month. */
async function targetOf(place: DeskDoorPlace, ticket: Row, name: DeskClockName, at: number): Promise<{ basis: deskCore.DeskClockBasis; minutes: number } | null> {
  const rows = deskDoorRows(place);
  const topic = textOf(ticket['topic_id']);
  if (name === 'resolution' && topic !== null) {
    const found = await rows.byId('topics', topic);
    if (found?.['kind'] === 'privacy') {
      const clocks = placeOfClocks(place);
      const { input } = await calendarOf(clocks, await hoursOfTeam(clocks, textOf(ticket['team_id'])));
      return { basis: 'calendar', minutes: Math.max(1, Math.round((deskCore.monthAfter(at, input.zone) - at) / 60_000)) };
    }
  }
  const priority = textOf(ticket['priority']) ?? 'normal';
  const [target] = await rows.where('targets', { priority }, 1);
  const column = name === 'first' ? 'first_min' : name === 'next' ? 'next_min' : 'resolution_min';
  const minutes = Number(target?.[column] ?? NaN);
  // No target for this priority: the clock does not run, rather than run against nothing.
  return Number.isFinite(minutes) && minutes > 0 ? { basis: 'business', minutes: Math.trunc(minutes) } : null;
}

/** The next round's number of a clock, after every round it has had. */
const nextRound = (rounds: readonly DeskClockRow[], name: DeskClockName): number => rounds.filter((row) => row.name === name).reduce((top, row) => Math.max(top, row.round), 0) + 1;
/** A round of this clock still counting or paused: not stopped. */
const live = (rounds: readonly DeskClockRow[], name: DeskClockName): DeskClockRow | undefined => rounds.find((row) => row.name === name && row.state.stoppedAt === null);

/**
 * New rounds of these clocks, from `at`, unless one of each is live already.
 * Then the ticket's stamps from all its rounds. A clock with no target for the
 * ticket's priority starts no round.
 */
export async function startRounds(place: DeskDoorPlace, ticket: Row, names: readonly DeskClockName[], at: number): Promise<void> {
  const clocks = placeOfClocks(place);
  const id = String(ticket['id']);
  const rounds = await readRounds(clocks, id);
  for (const name of names) {
    if (live(rounds, name) !== undefined) continue;
    const target = await targetOf(place, ticket, name, at);
    if (target === null) continue;
    const row: DeskClockRow = {
      id: null,
      ticket: id,
      team: textOf(ticket['team_id']),
      topic: textOf(ticket['topic_id']),
      name,
      round: nextRound(rounds, name),
      startedAt: deskCore.onMinute(at),
      calendarVersion: null,
      state: deskCore.startRound(target.basis, target.minutes, at),
    };
    // Waiting on the customer: a round started now waits with the others.
    if (ticket['state'] === 'waiting' && target.basis === 'business') row.state = { ...row.state, runningSince: null };
    await saveRound(clocks, row);
    rounds.push(row);
  }
  await stampTicket(clocks, id, await calendarOfTicket(place, ticket));
}

/**
 * Every live round paused at `at` (Waiting), run on from `at` (leaving it), or
 * stopped (Solved and Closed: the request is answered, met or missed as it
 * stands). A calendar round never pauses: a month is a month.
 */
async function pauseOrResume(place: DeskDoorPlace, ticket: Row, how: 'pause' | 'resume' | 'stop', at: number): Promise<void> {
  const clocks = placeOfClocks(place);
  const calendar = await calendarOfTicket(place, ticket);
  for (const row of await readRounds(clocks, String(ticket['id']))) {
    if (row.state.stoppedAt !== null) continue;
    if (how === 'stop') {
      await saveRound(clocks, { ...row, state: deskCore.stopRound(calendar, row.state, at) });
      continue;
    }
    if (row.state.basis === 'calendar') continue;
    if (how === 'pause' && row.state.runningSince !== null) await saveRound(clocks, { ...row, state: deskCore.pauseRound(calendar, row.state, at) });
    if (how === 'resume' && row.state.runningSince === null) await saveRound(clocks, { ...row, state: deskCore.resumeRound(row.state, at) });
  }
}

export interface DeskMove {
  /** Who moves it: a person's id, or null for the desk itself (a mail, a job). */
  by: string | null;
  /** Why, in the history's words: `customer-reply`, `reply-undelivered`, `agent`. */
  why: string;
  at: number;
  data?: Readonly<Record<string, unknown>> | undefined;
}

export interface DeskMoved {
  moved: boolean;
  from: string;
  to: string;
  before: Row;
  after: Row;
}

/**
 * The ticket moved to `to`, with its history and its clocks. Nothing is
 * written when it is there already. Run in the caller's transaction, holding
 * the ticket's lock.
 */
export async function moveTicketState(place: DeskDoorPlace, ticketId: string, to: DeskState, move: DeskMove): Promise<DeskMoved> {
  const rows = deskDoorRows(place);
  const before = await rows.byId('tickets', ticketId);
  if (before === null) throw new AppError(404, 'NOT_FOUND', 'Ticket not found.', { ticket: ticketId });
  const from = String(before['state'] ?? '');
  if (from === to) return { moved: false, from, to, before, after: before };
  if (!isState(from) || !DESK_MOVES[from].includes(to)) throw new DeskMoveRefusedError(from, to);

  const values: Row = { state: to, customer_state: customerStateOf(to), updated_at: rows.instant('tickets', 'updated_at', move.at) };
  if (to === 'solved') values['solved_at'] = rows.instant('tickets', 'solved_at', move.at);
  if (from === 'solved') values['solved_at'] = null;
  if (to === 'closed' && rows.has('tickets', 'closed_at')) values['closed_at'] = rows.instant('tickets', 'closed_at', move.at);
  await rows.update('tickets', ticketId, values);
  await rows.insert('events', { ticket_id: ticketId, kind: 'state', by_user_id: move.by, from_state: from, to_state: to, data: { why: move.why, ...(move.data ?? {}) }, at: rows.instant('events', 'at', move.at) });

  const after = { ...before, state: to, customer_state: customerStateOf(to), solved_at: to === 'solved' ? new Date(move.at).toISOString() : from === 'solved' ? null : before['solved_at'] };
  if (to === 'solved' || to === 'closed') await pauseOrResume(place, after, 'stop', move.at);
  else if (to === 'waiting') await pauseOrResume(place, after, 'pause', move.at);
  if (from === 'waiting' && to !== 'solved' && to !== 'closed') await pauseOrResume(place, after, 'resume', move.at);
  // Reopened: the request is not resolved after all, and a new round of its resolution runs.
  if (from === 'solved' && to === 'open') await startRounds(place, after, ['resolution'], move.at);
  else await stampTicket(placeOfClocks(place), ticketId, await calendarOfTicket(place, after));
  return { moved: true, from, to, before, after: (await rows.byId('tickets', ticketId)) ?? after };
}

/** When a ticket was solved, as an instant; null when it is not. */
export const solvedAtOf = (ticket: Row): number | null => instantOf(ticket['solved_at']);
