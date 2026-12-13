// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TICKET'S CLOCKS: one round of a first-reply, next-reply or resolution
 * clock, how far it has run, and the instants it reaches at risk and missed.
 *
 * A round keeps what was counted up to its last checkpoint (`used`) and, while
 * it runs, the instant it has run from since (`runningSince`). Every change —
 * a pause, a restart, an edit to the hours — first checkpoints it, so a count
 * is never made again over time already counted, and an edit applies from
 * that moment on. A stopped round never changes again.
 *
 *  - Missed is `used > target`: a clock due at the evening's close stays at
 *    risk until the first minute of the next morning, never "missed" at the
 *    close. So `missAt` is the instant used reaches target + 1.
 *  - At risk is the last share of the target (25%, the desk's rule): from
 *    `used >= ceil(target × (100 − share) / 100)`. A `calendar` round is at
 *    risk in its last seven days instead, whatever its month's length.
 *  - A paused round that had already missed stays missed: the instant it went
 *    past is kept (`missAt`), and the reason line reads it.
 *  - A `calendar` round (a data-protection request) counts every minute, and
 *    is due a calendar month on: the business's hours do not apply.
 *
 * The queue reads three instants from a ticket's live rounds, stored on the
 * ticket in the write that moved them ({@link ticketStamps}): the band is then
 * one comparison with the server's now, in SQL, on every engine.
 *
 * Pure: no I/O, and `now` is always handed in.
 */
import { addWorkingMinutes, onMinute, workingMinutesBetween, type WorkingCalendar } from './calendar.js';
import { dateOfDayNumber, instantOfWall, knownZone, wallAt, dayNumberOf } from './zone.js';

const MINUTE = 60_000;

/** How a round counts: the desk's working minutes, or every minute. */
export type DeskClockBasis = 'business' | 'calendar';

/** How a stopped round ended. `void`: it does not count (a reply that never reached the customer). */
export type DeskClockOutcome = 'met' | 'missed' | 'void';

/** One round of a clock, as the door keeps it. Instants are ms. */
export interface DeskClockRound {
  basis: DeskClockBasis;
  /** The target, in minutes. */
  target: number;
  /** Minutes counted up to the last checkpoint. */
  used: number;
  /** While running: the instant counted from. Null while paused or stopped. */
  runningSince: number | null;
  /** The instant the round went past its target, once it has. */
  missAt: number | null;
  /** The instant it stopped, and how it ended. */
  stoppedAt: number | null;
  outcome: DeskClockOutcome | null;
}

/** Where a round stands at an instant. */
export type DeskClockBand = 'ok' | 'at_risk' | 'missed' | 'paused' | 'met' | 'void';

export interface DeskClockReading {
  band: DeskClockBand;
  /** Minutes counted by then, and left of the target (below 0 once missed). */
  used: number;
  left: number;
  /** While running: the instant it reaches its target. Null while paused or stopped, or when it never does. */
  dueAt: number | null;
  /** While running: the instant it reaches its last share. Null when it never does. */
  riskAt: number | null;
  /** The instant used passes the target: kept once reached, and ahead while running. */
  missAt: number | null;
  /** True when a business round's calendar has no working time: "No working hours set". It never moves. */
  noHours: boolean;
}

/** The desk's at-risk share, in percent of the target. */
export const AT_RISK_SHARE = 25;

/** A calendar that is always open: a `calendar` round counts on it. */
const ALWAYS: WorkingCalendar = { zone: 'UTC', noHours: false, spansOn: () => [] };

const minutesOn = (calendar: WorkingCalendar, basis: DeskClockBasis, from: number, to: number): number =>
  basis === 'calendar' ? Math.max(0, (onMinute(to) - onMinute(from)) / MINUTE) : workingMinutesBetween(calendar, from, to);

const instantOn = (calendar: WorkingCalendar, basis: DeskClockBasis, from: number, minutes: number): number | null =>
  basis === 'calendar' ? onMinute(from) + Math.max(0, Math.ceil(minutes)) * MINUTE : addWorkingMinutes(calendar, from, minutes);

const countsOn = (calendar: WorkingCalendar, basis: DeskClockBasis): WorkingCalendar => (basis === 'calendar' ? ALWAYS : calendar);

/** The minutes from which a round is at risk. */
export const riskMinutes = (target: number, share: number = AT_RISK_SHARE): number => Math.ceil((target * (100 - share)) / 100);

/** How long before its due time a data-protection request is at risk: its last seven days. */
export const PRIVACY_RISK_MINUTES = 7 * 24 * 60;

/** The minutes from which this round is at risk: the share of a working target, a calendar round's last seven days. */
const riskOf = (round: Pick<DeskClockRound, 'basis' | 'target'>, share: number): number =>
  round.basis === 'calendar' ? Math.max(0, round.target - PRIVACY_RISK_MINUTES) : riskMinutes(round.target, share);

/** A new round, running from `at`. */
export function startRound(basis: DeskClockBasis, target: number, at: number): DeskClockRound {
  return { basis, target, used: 0, runningSince: onMinute(at), missAt: null, stoppedAt: null, outcome: null };
}

/**
 * The instant a running round, counted from its checkpoint, reaches `minutes`.
 * One already reached by the checkpoint is placed at the checkpoint: the queue
 * only asks whether it is past.
 */
function reaches(calendar: WorkingCalendar, round: DeskClockRound, minutes: number): number | null {
  if (round.runningSince === null) return null;
  if (minutes <= round.used) return round.runningSince;
  return instantOn(countsOn(calendar, round.basis), round.basis, round.runningSince, minutes - round.used);
}

/** The minutes a round has counted by `now`. */
export function usedAt(calendar: WorkingCalendar, round: DeskClockRound, now: number): number {
  if (round.runningSince === null) return round.used;
  return round.used + minutesOn(calendar, round.basis, round.runningSince, Math.max(now, round.runningSince));
}

/**
 * The round with what it counted up to `at` folded in, still running from
 * `at`: before an edit to its target or hours, which then apply from here on.
 * The instant it went past its target is kept if it did on the way.
 */
export function checkpoint(calendar: WorkingCalendar, round: DeskClockRound, at: number): DeskClockRound {
  if (round.runningSince === null || round.stoppedAt !== null) return round;
  const to = Math.max(onMinute(at), round.runningSince);
  const used = usedAt(calendar, round, to);
  const missAt = round.missAt ?? (used > round.target ? reaches(calendar, round, round.target + 1) : null);
  return { ...round, used, runningSince: to, missAt };
}

/** The round paused at `at`: Waiting on the customer. */
export function pauseRound(calendar: WorkingCalendar, round: DeskClockRound, at: number): DeskClockRound {
  if (round.runningSince === null) return round;
  return { ...checkpoint(calendar, round, at), runningSince: null };
}

/** The round running again from `at`. A stopped round stays stopped. */
export function resumeRound(round: DeskClockRound, at: number): DeskClockRound {
  if (round.runningSince !== null || round.stoppedAt !== null) return round;
  return { ...round, runningSince: onMinute(at) };
}

/** The round stopped at `at`: met when it used no more than its target. A stopped round never changes again. */
export function stopRound(calendar: WorkingCalendar, round: DeskClockRound, at: number): DeskClockRound {
  if (round.stoppedAt !== null) return round;
  const counted = pauseRound(calendar, round, at);
  return { ...counted, stoppedAt: onMinute(at), outcome: counted.used > counted.target ? 'missed' : 'met' };
}

/** The round stopped as not counting: a reply that never reached the customer. */
export function voidRound(calendar: WorkingCalendar, round: DeskClockRound, at: number): DeskClockRound {
  if (round.stoppedAt !== null) return round;
  return { ...pauseRound(calendar, round, at), stoppedAt: onMinute(at), outcome: 'void' };
}

/** Where a round stands at `now`, and the instants the queue keeps. */
export function readRound(calendar: WorkingCalendar, round: DeskClockRound, now: number, share: number = AT_RISK_SHARE): DeskClockReading {
  const noHours = round.basis === 'business' && calendar.noHours;
  const used = usedAt(calendar, round, now);
  const left = round.target - used;
  if (round.stoppedAt !== null) {
    return { band: round.outcome === 'void' ? 'void' : round.outcome === 'missed' ? 'missed' : 'met', used, left, dueAt: null, riskAt: null, missAt: round.missAt, noHours };
  }
  if (round.runningSince === null) {
    return { band: round.missAt !== null || used > round.target ? 'missed' : 'paused', used, left, dueAt: null, riskAt: null, missAt: round.missAt, noHours };
  }
  const dueAt = reaches(calendar, round, round.target);
  const riskAt = reaches(calendar, round, riskOf(round, share));
  const missAt = round.missAt ?? reaches(calendar, round, round.target + 1);
  const band: DeskClockBand = used > round.target ? 'missed' : used >= riskOf(round, share) ? 'at_risk' : 'ok';
  return { band, used, left, dueAt, riskAt, missAt, noHours };
}

/** What a ticket stores of its live rounds, so the queue can band and sort them in SQL. */
export interface DeskTicketStamps {
  /** The soonest a running round is at risk: the last share of a working target, a calendar round's last seven days. */
  riskAt: number | null;
  /** The soonest a live round went, or goes, past its target: kept while paused once passed. */
  missAt: number | null;
  /** The soonest a running round is due. */
  dueAt: number | null;
  /** Whether any round is running. */
  running: boolean;
}

const soonest = (values: readonly (number | null)[]): number | null => values.reduce<number | null>((low, value) => (value === null ? low : low === null || value < low ? value : low), null);

/**
 * The stamps of a ticket from its live rounds. Read at a stored instant `now`
 * they give the band: missed when `missAt <= now`, at risk when
 * `riskAt <= now`, ok while running, otherwise paused.
 */
export function ticketStamps(calendar: WorkingCalendar, rounds: readonly DeskClockRound[], share: number = AT_RISK_SHARE): DeskTicketStamps {
  const live = rounds.filter((round) => round.stoppedAt === null);
  const running = live.filter((round) => round.runningSince !== null);
  return {
    riskAt: soonest(running.map((round) => reaches(calendar, round, riskOf(round, share)))),
    missAt: soonest(live.map((round) => round.missAt ?? (round.runningSince === null ? null : reaches(calendar, round, round.target + 1)))),
    dueAt: soonest(running.map((round) => reaches(calendar, round, round.target))),
    running: running.length > 0,
  };
}

/** The band of a ticket from its stamps at `now`: the queue's own reading, in one place. */
export function bandOf(stamps: DeskTicketStamps, now: number): 'missed' | 'at_risk' | 'ok' | 'paused' {
  if (stamps.missAt !== null && stamps.missAt <= now) return 'missed';
  if (stamps.riskAt !== null && stamps.riskAt <= now) return 'at_risk';
  return stamps.running ? 'ok' : 'paused';
}

/**
 * A calendar month on from `at`, on the wall of `zone`: the same day and
 * time next month, or the month's last day when it is shorter. A
 * data-protection request is due then.
 */
export function monthAfter(at: number, zone: string): number {
  const known = knownZone(zone);
  const wall = wallAt(at, known);
  const month = wall.month === 12 ? 1 : wall.month + 1;
  const year = wall.month === 12 ? wall.year + 1 : wall.year;
  const last = dateOfDayNumber(dayNumberOf(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1) - 1).day;
  return onMinute(instantOfWall({ year, month, day: Math.min(wall.day, last), hour: wall.hour, minute: wall.minute }, known));
}
