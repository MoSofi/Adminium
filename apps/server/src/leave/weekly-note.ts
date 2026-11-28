// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO IS AWAY NEXT WEEK, for one manager's weekly team note: their direct
 * reports' booked days, as the manager may be told of them (`team.ts`), each
 * "Away" with no type. A discreet type and a day before they became this
 * person's manager read as everything else does, so a sick report, parental
 * leave and a holiday are told alike and none is left out: the note never says
 * "nobody is away" while somebody is. A request still waiting is not that yet,
 * and a public holiday is nobody's absence. Sample people are left out.
 *
 * And WHAT WAITS FOR THEM: their own queue, as they see it on the desk (no
 * second copy of who decides), each request by its days alone. Reads only.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { DoorFacts } from './door-facts.js';
import { todayOf, type LeavePerson } from './facts.js';
import { QUEUE_BADGE_CAP, queueFor } from './queue.js';
import type { WeeklyDecision, WeeklyLine } from './weekly-words.js';

/** The Monday and Sunday of the week after the one this day is in. */
export function nextWeekOf(day: string): { from: string; to: string } {
  const back = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(core.weekdayOf(day));
  const from = core.addDays(day, 7 - back);
  return { from, to: core.addDays(from, 6) };
}

/** Whether this person manages anybody on the books. */
export function managesAnybody(door: Pick<DoorFacts, 'setup'>, manager: LeavePerson): boolean {
  return [...door.setup.people.values()].some((one) => one.managerId === manager.id && (one.leftOn === null || one.leftOn >= todayOf(door.setup, one.id)));
}

/** Each direct report away in the window, by name, in a fixed order (by name, then row): never by how long. */
export async function awayNextWeek(door: DoorFacts, manager: LeavePerson, window: { from: string; to: string }): Promise<WeeklyLine[]> {
  const isSample = await door.samples();
  const reports = new Map([...door.setup.people.values()].filter((one) => one.managerId === manager.id && one.id !== manager.id && !isSample(one.id)).map((one) => [one.id, one]));
  if (reports.size === 0) return [];
  const days = new Map<string, Map<string, Set<'am' | 'pm'>>>();
  for (const row of await door.kept.liveBetween(window.from, window.to)) {
    if (!reports.has(row.employeeId) || row.requestId === null || row.kind === 'holiday' || row.state === 'pending') continue;
    if (!door.setup.types.has(row.typeId)) continue;
    const theirs = days.get(row.employeeId) ?? new Map<string, Set<'am' | 'pm'>>();
    const parts = theirs.get(row.day) ?? new Set<'am' | 'pm'>();
    parts.add(row.part === 'pm' ? 'pm' : 'am');
    theirs.set(row.day, parts);
    days.set(row.employeeId, theirs);
  }
  return [...days.entries()]
    .map(([id, theirs]) => ({ id, name: reports.get(id)!.name, days: [...theirs.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, parts]) => ({ day, parts: [...parts].sort() })) }))
    .sort((a, b) => a.name.localeCompare(b.name) || core.compareIds(a.id, b.id))
    .map(({ name, days: list }) => ({ name, days: list }));
}

/**
 * The requests waiting for this manager's decision, from the queue they see
 * (`queueFor`, read as them: a sample person's request is never in it), and
 * how many as their badge counts them. Each by its days alone: no type, no
 * name. Nobody's account, nothing waits.
 */
export async function waitingFor(door: DoorFacts, manager: LeavePerson): Promise<{ count: string; lines: WeeklyDecision[] }> {
  if (manager.userId === null) return { count: '0', lines: [] };
  const theirs: DoorFacts = { ...door, me: manager, userId: manager.userId, isHr: door.accounts.hr.has(manager.userId) };
  const queue = await queueFor(theirs, { limit: QUEUE_BADGE_CAP });
  return { count: queue.badge ?? String(queue.data.length), lines: queue.data.map((line) => ({ first: line.first_day, last: line.last_day, units: line.units })) };
}
