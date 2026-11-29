// SPDX-License-Identifier: AGPL-3.0-only
/** What the leave figures answer, as types and nothing else (`figures.ts` works them out). */
import type { LeaveClosing } from './periods/api.js';

export interface LeaveTiles {
  /** On the books today: started or not, and not past their last day. */
  people: number;
  active: number;
  joining: number;
  leaving: number;
  /** Away today, on anything that is not a public holiday. */
  awayToday: number;
  waiting: number;
  waitingManager: number;
  waitingHr: number;
  waitingChange: number;
  /** Annual leave of the year, in days: taken up to today, booked after it, and still waiting. */
  taken: number;
  booked: number;
  pending: number;
}

export interface LeaveWeek {
  /** Its Monday. */
  start: string;
  approved: number;
  waiting: number;
}

export interface LeaveTeam {
  /** The department's key; `''` for people in none. */
  key: string;
  label: string;
  people: number;
}

export type NeedsYouLine =
  | { kind: 'contested'; limit: string; department: { key: string; label: string } | null; first_day: string; last_day: string; places: number; asking: number; closes_on: string | null }
  | { kind: 'at-hr'; request: string; employee: string; name: string; days: number; step: number | null; change: boolean; sample: boolean }
  | { kind: 'notices'; due: number; due_by: string | null; bounced: number }
  | { kind: 'starts' | 'last-day'; employee: string; name: string; day: string; sample: boolean };

/**
 * The absence-by-team report: annual leave taken in a period, by team, in a
 * fixed order. A team of fewer than five gets no figure (`withheld`), nor does
 * the next smallest when only one is that small.
 */
export interface LeaveTeamReport {
  asOf: string;
  from: string;
  to: string;
  /** Days taken, each team's people beside them. */
  teams: (LeaveTeam & { days: number })[];
  withheld: LeaveTeam[];
}

/** Every Overview figure but the confidential count, which is the reader's own. */
export interface LeaveFigureSet {
  asOf: string;
  year: number;
  tiles: LeaveTiles;
  weeks: LeaveWeek[];
  months: { month: string; days: number }[];
  teams: { shown: (LeaveTeam & { days: number })[]; withheld: LeaveTeam[] };
  closing: LeaveClosing | null;
  needsYou: NeedsYouLine[];
}

export interface SetupGap {
  count: number;
  /** The first of them by name, for HR to open; `count` says how many there are. */
  people: { id: string; name: string }[];
}

export interface LeaveSetupFigures {
  asOf: string;
  people: number;
  sample: number;
  gaps: { noManager: SetupGap; noPattern: SetupGap; noLocation: SetupGap; noSignIn: SetupGap };
  places: { id: string; name: string; zone: string; policyGroup: string | null; years: { year: number; confirmed: boolean }[] }[];
  /** Each group's rules; `limits` is what its preset does not model, in the reader's language, for where HR picks a country. */
  policyGroups: { id: string; preset: string | null; policies: number; defaultUnconfirmed: boolean; limits: string[] }[];
  patterns: number;
  types: number;
  /** People whose row is linked to an account. */
  linked: number;
}
