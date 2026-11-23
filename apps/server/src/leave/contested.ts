// SPDX-License-Identifier: AGPL-3.0-only
/**
 * CONTESTED DAYS: more people asking than a limit has places. Each person sees
 * the requests they decide. A manager with a split group is told how many more
 * are with somebody else, and the whole side-by-side is HR's. A cover or the
 * next person up gets names, days and fit: what somebody had last year and what
 * they would have left are facts about their leave, so those are absent.
 *
 * Listed by name, because the order somebody asked in is not a reason.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../crud/mask.js';
import { dayOf, instantOf } from '../crud/states.js';
import { NotFoundError, ValidationFailedError } from '../errors.js';
import { figuresOf, mayOf } from './card.js';
import { deciderRequestOf, roleOf, type DoorFacts, type DoorRole } from './door-facts.js';
import type { LeavePerson, LeaveTypeFacts, LeaveWindow } from './facts.js';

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

const inGroup = (limit: LeaveWindow, person: LeavePerson | undefined): boolean => person !== undefined && (limit.departmentId === null || limit.departmentId === person.departmentId);
const yearBefore = (day: string): string => `${String(Number(day.slice(0, 4)) - 1).padStart(4, '0')}${day.slice(4)}`;

/** Whether they had time off of a limited type in this window a year ago. */
async function hadLastYear(door: DoorFacts, person: LeavePerson, limit: LeaveWindow): Promise<boolean> {
  const [from, to] = [yearBefore(limit.first), yearBefore(limit.last)];
  return (await door.kept.days(person.id)).some((row) => row.day >= from && row.day <= to && row.state === 'approved' && door.setup.types.get(row.typeId)?.limited === true);
}

async function rowFor(door: DoorFacts, row: Row, person: LeavePerson, type: LeaveTypeFacts, as: ContestedRow['as'], answer: core.Deciders, signer: string | undefined, days: string[], limit: LeaveWindow): Promise<ContestedRow> {
  const { fits, balance } = await figuresOf(door, row, person, type);
  const first = dayOf(row['first_day']);
  const after = first === null ? undefined : balance?.find((one) => one.year === core.yearOf(first))?.after;
  const at = instantOf(row['updated_at']);
  return {
    id: String(row['id']),
    as,
    name: person.name,
    status: String(row['status']),
    step: row['step'] === null || row['step'] === undefined ? null : Number(row['step']),
    first_day: first,
    last_day: dayOf(row['last_day']),
    units: Number(row['units'] ?? 0),
    days,
    updated_at: at === null ? null : new Date(at).toISOString(),
    fits,
    ...mayOf(door, as, row, answer, signer),
    ...(as === 'manager' || as === 'hr' ? { ...(after === undefined ? {} : { balanceAfter: after }), hadLastYear: await hadLastYear(door, person, limit) } : {}),
  };
}

export async function contestedPreview(door: DoorFacts, query: { limitId: string; days: readonly string[] }): Promise<ContestedPreview> {
  const limit = door.setup.limits.find((one) => one.id === query.limitId);
  if (limit === undefined) throw new NotFoundError('Record not found.');
  const days = [...new Set(query.days)].sort();
  if (days.some((day) => day < limit.first || day > limit.last)) throw new ValidationFailedError('Those days are outside this limit.', { fields: { days: { code: 'outside' } } });
  const wanted = new Set(days);
  const live = (await door.kept.liveBetween(limit.first, limit.last)).filter((row) => wanted.has(row.day) && door.setup.types.get(row.typeId)?.limited === true && inGroup(limit, door.setup.people.get(row.employeeId)));

  // A place is approved leave of a limited type, by person: what the save holds a request to.
  const places = limit.places ?? 0;
  const shownDays = days.map((day) => {
    const taken = new Set(live.filter((row) => row.day === day && row.state !== 'pending').map((row) => row.employeeId)).size;
    return { day, places, taken, left: Math.max(places - taken, 0) };
  });

  const waiting = new Map<string, Set<string>>();
  for (const row of live) {
    if (row.state !== 'pending' || row.requestId === null) continue;
    waiting.set(row.requestId, (waiting.get(row.requestId) ?? new Set()).add(row.day));
  }
  const ids = [...waiting.keys()];
  const stored = await door.kept.requestRows(door.target.table, ids);
  const signers = await door.kept.firstSigners(ids);
  const rows: ContestedRow[] = [];
  let others = 0;
  for (const row of stored) {
    if (row['status'] !== 'pending') continue;
    const held = deciderRequestOf(door, row, signers);
    if (held === null) continue;
    const answer = core.decidersOf(held.request, held.facts);
    const named = door.me !== null && answer.decision && answer.who.includes(door.me.id);
    if (!named && !door.isHr) {
      others += 1;
      continue;
    }
    const as = roleOf(door, held.person, answer);
    // HR's own request is in the group, and is not theirs to weigh.
    if (as === null || as === 'person') {
      others += 1;
      continue;
    }
    const id = String(row['id']);
    rows.push(await rowFor(door, row, held.person, held.type, as, answer, signers.get(id), [...(waiting.get(id) ?? [])].sort(), limit));
  }
  // Somebody who decides none of these learns nothing of them, not even that they are there.
  if (rows.length === 0 && !door.isHr) throw new NotFoundError('Record not found.');
  rows.sort((a, b) => (a.name === b.name ? (a.id < b.id ? -1 : 1) : a.name < b.name ? -1 : 1));
  const partial = !door.isHr && (others > 0 || rows.some((row) => row.hadLastYear === undefined));
  return { limitId: limit.id, days: shownDays, rows, others, ...(partial ? { hrSeesMore: true as const } : {}) };
}
