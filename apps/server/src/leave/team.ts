// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A manager's view of their direct reports, and HR's of anyone. A cover has
 * none: they decide for these people, and read one request at a time.
 *
 * Each day is judged alone. A discreet type reaches a manager only for days
 * since they became this person's manager; an earlier day reads "Away", with no
 * type and no state, because a state of `reported` would say sick.
 *
 * A sample person is listed like anyone, marked as sample: nothing can be
 * decided on them, so they are never in a queue.
 */
import { leaveCore as core } from '@adminium/manifest';

import { NotFoundError, ValidationFailedError } from '../errors.js';
import type { DoorFacts } from './door-facts.js';
import type { LeaveTeamDay, LeaveTeamLine } from './door-types.js';
import type { LeavePerson } from './facts.js';

/** The longest window one call reads. */
export const TEAM_MAX_SPAN = 92;

/** Whose days this person may read: one they name, or everyone they may. */
function peopleFor(door: DoorFacts, named: string | undefined): LeavePerson[] {
  const mine = (one: LeavePerson): boolean => door.isHr || (door.me !== null && one.managerId === door.me.id);
  if (named === undefined) return [...door.setup.people.values()].filter(mine);
  const one = door.setup.people.get(named);
  if (one === undefined || !mine(one)) throw new NotFoundError('Record not found.');
  return [one];
}

export async function teamFor(door: DoorFacts, query: { person?: string | undefined; from: string; to: string }): Promise<LeaveTeamLine[]> {
  const { from, to } = query;
  if (to < from) throw new ValidationFailedError('The last day is before the first.', { fields: { to: { code: 'before-first' } } });
  if (core.daysBetween(from, to) > TEAM_MAX_SPAN) throw new ValidationFailedError('That is too long a window.', { fields: { to: { code: 'too-long' } } });
  const people = peopleFor(door, query.person);
  const wanted = new Set(people.map((one) => one.id));
  const live = (await door.kept.liveBetween(from, to)).filter((row) => wanted.has(row.employeeId) && row.requestId !== null);
  const lines: LeaveTeamLine[] = [];
  const isSample = await door.samples();
  for (const person of people) {
    const days = new Map<string, LeaveTeamDay>();
    for (const row of live.filter((one) => one.employeeId === person.id)) {
      const type = door.setup.types.get(row.typeId);
      if (type === undefined) continue;
      const shown = door.isHr || !type.discreet || (person.managerSince !== null && row.day >= person.managerSince);
      // A hidden day is somebody away. One still waiting to be decided is not that yet.
      if (!shown && row.state === 'pending') continue;
      const key = shown ? `${row.day}\u0000${type.id}\u0000${row.state}` : `${row.day}\u0000away`;
      const held = days.get(key) ?? { day: row.day, parts: [], ...(shown ? { state: row.state, type: { id: type.id, code: type.code } } : { label: 'Away' as const }) };
      if (!held.parts.includes(row.part)) held.parts.push(row.part);
      days.set(key, held);
    }
    if (days.size === 0 && query.person === undefined) continue;
    lines.push({ person: person.id, name: person.name, ...(isSample(person.id) ? { sample: true as const } : {}), days: [...days.values()].map((one) => ({ ...one, parts: [...one.parts].sort() })).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)) });
  }
  return lines;
}
