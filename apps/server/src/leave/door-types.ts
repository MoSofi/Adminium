// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The leave door's answers, as types and nothing else: the runtime names them,
 * and the code that works them out reads the runtime's types.
 */
import type { leaveCore as core } from '@adminium/manifest';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import type { Row } from '../crud/mask.js';
import type { WriteTarget } from '../crud/write-context.js';

/**
 * A change waiting on approved leave: new dates, coming back early, or giving
 * the whole request up. A request given up asks for no days, so its days are
 * null. Its reason is the person's, said when they asked.
 */
export interface LeaveProposal {
  kind: 'change' | 'back-early' | 'cancel';
  first_day: string | null;
  last_day: string | null;
  first_part: string | null;
  last_part: string | null;
  reason: string | null;
  askedAt: string | null;
  /** The same as `kind: 'cancel'`, for readers of the shape before `kind`. */
  cancel?: true;
}

/** Why a request waits for this person: they decide it, they cover, it moved up to them, or it is HR's. */
export type QueueWhy = 'decider' | 'cover' | 'next-up' | 'hr';

/** How somebody stands to one request. */
export type DoorRole = 'person' | 'manager' | 'cover' | 'next-up' | 'hr';

export interface LeaveCard {
  id: string;
  as: DoorRole;
  status: string;
  step: number | null;
  name: string;
  first_day: string | null;
  last_day: string | null;
  first_part: string | null;
  last_part: string | null;
  units: number;
  updated_at: string | null;
  fits: boolean;
  may: string[];
  /** When the person asked. */
  askedAt: string | null;
  /** Why it waits for the asker, while it does. */
  why?: QueueWhy;
  /** The asker's approval would be a first step, with a second to follow. */
  secondStep?: true;
  proposal?: LeaveProposal;
  note?: string;
  noteNeeded?: true;
  type?: { id: string; code: string };
  label?: 'Time off';
  balance?: { year: number; before: number; after: number }[];
  /** `mine`: somebody who reports to the asker. */
  alsoAway?: { name: string; days: string[]; mine?: true }[];
  events?: { kind: string; at: string | null; as_role: string | null; from_state: string | null; to_state: string | null; data: Record<string, unknown> | null }[];
}

export interface LeaveQueueLine extends Pick<LeaveCard, 'id' | 'status' | 'step' | 'name' | 'first_day' | 'last_day' | 'first_part' | 'last_part' | 'units' | 'updated_at' | 'may' | 'askedAt' | 'secondStep' | 'proposal' | 'type' | 'label'> {
  as: Exclude<DoorRole, 'person'>;
  why: QueueWhy;
}

export interface LeaveQueue {
  data: LeaveQueueLine[];
  nextCursor: string | null;
  /** On the first page only. */
  badge?: string;
}

export interface LeaveTeamDay {
  day: string;
  parts: string[];
  state?: string;
  type?: { id: string; code: string };
  label?: 'Away';
}

export interface LeaveTeamLine {
  person: string;
  name: string;
  /** One of the app's sample people: shown, and nothing can be decided on them. */
  sample?: true;
  days: LeaveTeamDay[];
}

/** The away answer, with the app's sample people marked. */
export type LeaveAwayAnswer = Omit<Extract<core.AwayAnswer, { from: string }>, 'rows'> & { rows: (Extract<core.AwayAnswer, { from: string }>['rows'][number] & { sample?: true })[] };

export interface ContestedRow {
  id: string;
  as: Exclude<DoorRole, 'person'>;
  name: string;
  status: string;
  step: number | null;
  first_day: string | null;
  last_day: string | null;
  units: number;
  days: string[];
  updated_at: string | null;
  fits: boolean;
  may: string[];
  noteNeeded?: true;
  balanceAfter?: number;
  hadLastYear?: boolean;
}

export interface ContestedPreview {
  limitId: string;
  days: { day: string; places: number; taken: number; left: number }[];
  rows: ContestedRow[];
  /** Requests on these days that are with another manager. */
  others: number;
  hrSeesMore?: true;
}

export type LeaveFeedPart = 'full' | 'am' | 'pm';

/** One entry: a run of whole days under one title, or one half day. */
export interface LeaveFeedLine {
  person: string;
  /** Always the holder's own: a feed holds nobody else's days. */
  own: true;
  title: string;
  first: string;
  last: string;
  part: LeaveFeedPart;
  /** What the entry's UID is made from beside its days; never written out, and never a type. */
  key: string;
}

export interface LeaveFeedAnswer {
  from: string;
  to: string;
  lines: LeaveFeedLine[];
}

export interface LeaveDoor {
  /** Who decides this request now, by account. */
  deciders(target: WriteTarget, rule: TableLeaveRule, userId: string, row: Row): Promise<{ step: number | null; who: { userId: string; as: DoorRole }[]; recordable: boolean } | null>;
  /** How this person stands to a request and the moves its card offers them; null is "not there". */
  offer(target: WriteTarget, rule: TableLeaveRule, userId: string, row: Row): Promise<{ as: DoorRole; may: string[] } | null>;
  /** Whether this person has any part in a request. Anyone else is told it is not there, whatever state it is in. */
  mayKnow(target: WriteTarget, rule: TableLeaveRule, userId: string, row: Row): Promise<boolean>;
  /** Whoever decides these people's open requests now is told, once each. */
  retell(target: WriteTarget, rule: TableLeaveRule, employeeIds: readonly string[]): Promise<void>;
  /** The same for everyone who reports to this account: their cover changed. Whoever covers for them from today is told so. */
  retellReports(target: WriteTarget, rule: TableLeaveRule, forUserId: string): Promise<void>;
  /**
   * The daily job's part for one person, under their lock: whoever decides
   * their waiting requests now is told (the next person up as `waited` once the
   * wait has run out), whoever covers for them from today is told `covering`,
   * and a sick report whose last day has gone by asks them `still-off` on a
   * day they work. Level-based: run again, it writes nothing. Answers how many
   * notices it wrote.
   */
  daily(target: WriteTarget, rule: TableLeaveRule, employeeId: string): Promise<number>;
  /**
   * The weekly job's part for one manager, under their lock: what waits for
   * their decision and who of their direct reports is away next week (in the
   * manager's own zone), told once as `weekly`, its mail in their words.
   * Nothing waiting and nobody away, nothing written. Answers how many
   * notices it wrote.
   */
  weekly(target: WriteTarget, rule: TableLeaveRule, managerId: string): Promise<number>;
  /** The one card of a request, in the shape fixed by who is asking; null is "not there". */
  card(target: WriteTarget, rule: TableLeaveRule, userId: string, row: Row): Promise<LeaveCard | null>;
  /** What waits for this person to decide, a page at a time. */
  queue(target: WriteTarget, rule: TableLeaveRule, userId: string, page: { cursor?: string | undefined; limit: number }): Promise<LeaveQueue>;
  /** A manager's direct reports, or HR's anyone, day by day. */
  team(target: WriteTarget, rule: TableLeaveRule, userId: string, query: { person?: string | undefined; from: string; to: string }): Promise<LeaveTeamLine[]>;
  /** A person's calendar feed: their own days, as a colleague is told of them (`feed-lines.ts`); null for nobody of this company. */
  feed(target: WriteTarget, rule: TableLeaveRule, userId: string): Promise<LeaveFeedAnswer | null>;
  /** Who is away, in the one answer a colleague gets: a name, "Away" and the days. */
  away(target: WriteTarget, rule: TableLeaveRule, userId: string, query: { from: string; to: string }): Promise<LeaveAwayAnswer>;
  /** The requests competing for a limit's places, as this person may weigh them. */
  contested(target: WriteTarget, rule: TableLeaveRule, userId: string, query: { limitId: string; days: readonly string[] }): Promise<ContestedPreview>;
  /** Name somebody to decide for a person, between two days. */
  coverSet(target: WriteTarget, rule: TableLeaveRule, userId: string, input: CoverInput): Promise<CoverRow>;
  /** The covers that stand today or later, as this person may read them: HR every one, anyone else their own and those naming them. */
  coversList(target: WriteTarget, rule: TableLeaveRule, userId: string): Promise<CoverLine[]>;
  /** End a cover. */
  coverDelete(target: WriteTarget, rule: TableLeaveRule, userId: string, id: string): Promise<{ for_user_id: string }>;
}

/** Who covers is named by their account, or by their row of the company, which the server reads the account from. */
export interface CoverInput {
  for_user_id: string;
  cover_user_id?: string | undefined;
  cover?: { employee: string } | undefined;
  from_day: string;
  to_day: string;
}

/** One cover, by the names colleagues call the two people. Account ids are HR's alone. */
export interface CoverLine {
  id: string;
  for_employee_id: string;
  for_name: string;
  cover_employee_id: string;
  cover_name: string;
  from_day: string;
  to_day: string;
  for_user_id?: string;
  cover_user_id?: string;
}

export interface CoverRow {
  id: string;
  for_user_id: string;
  cover_user_id: string;
  /** The cover's row of the company, and the name a colleague calls them. */
  cover_employee_id: string;
  cover_name: string;
  from_day: string;
  to_day: string;
}
