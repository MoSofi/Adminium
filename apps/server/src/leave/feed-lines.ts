// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT ONE PERSON'S LEAVE FEED HOLDS: their own leave in full, and, for a
 * manager, their direct reports' leave. Nothing of anybody else: not a
 * colleague, not a cover's people, not HR's company. Reads only.
 *
 *  - Their own days carry the type's name: it is their own leave, with every
 *    date, a discreet type before it starts and a running absence to its end.
 *  - A report's days carry the person's name and the type's name, except a
 *    discreet type, which is `Time off` on every day, whatever the card would
 *    show: a feed leaves Adminium for a calendar service, so it says no more
 *    than the least a manager may be told (the card's own label).
 *  - Only time off that is on: a request still waiting is not in it, and a
 *    public holiday inside an allowance (a day with no request) is nobody away.
 *  - No reason, no state, no balance, no link: a line is a title and its days.
 *
 * The window is counted from the holder's own today, in their location's zone.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { DoorFacts } from './door-facts.js';
import type { LeaveFeedAnswer, LeaveFeedLine, LeaveFeedPart } from './door-types.js';
import { todayOf } from './facts.js';

/** How far a feed reaches, back and ahead of the holder's today. */
export const LEAVE_FEED_DAYS_BACK = 30;
export const LEAVE_FEED_DAYS_AHEAD = 365;
/** The most entries one feed holds. */
export const LEAVE_FEED_MAX_ENTRIES = 2_000;

/** What a report's discreet day is called, and a type with no name of its own. */
export const TIME_OFF = 'Time off';

/** The types' own names, where the types table keeps one: the engine's leave word asks only for a code. */
async function typeNames(door: DoorFacts): Promise<Map<string, string>> {
  const table = door.target.view.table(door.rule.tables.types);
  if (!table.columns.has('name') || !table.columns.has('id')) return new Map();
  const rows = (await door.db.selectFrom(table.id as never).select(['id', 'name'] as never).execute()) as { id: unknown; name: unknown }[];
  return new Map(rows.flatMap((row) => (typeof row.name === 'string' && row.name.trim() !== '' ? [[String(row.id), row.name.trim()] as const] : [])));
}

const partOf = (halves: ReadonlySet<string>): LeaveFeedPart => (halves.has('am') && halves.has('pm') ? 'full' : halves.has('pm') ? 'pm' : 'am');

/** The holder's feed, or null for somebody who is no person of this company. */
export async function feedFor(door: DoorFacts): Promise<LeaveFeedAnswer | null> {
  const me = door.me;
  if (me === null) return null;
  const today = todayOf(door.setup, me.id);
  const from = core.addDays(today, -LEAVE_FEED_DAYS_BACK);
  const to = core.addDays(today, LEAVE_FEED_DAYS_AHEAD);
  const isSample = await door.samples();
  const reports = [...door.setup.people.values()].filter((one) => one.id !== me.id && one.managerId === me.id && !isSample(one.id));
  const people = new Map([[me.id, me], ...reports.map((one) => [one.id, one] as const)]);
  const names = await typeNames(door);

  // Each person's days under each title, with the halves of each day.
  const held = new Map<string, { person: string; own: boolean; title: string; key: string; days: Map<string, Set<string>> }>();
  for (const row of await door.kept.liveBetween(from, to)) {
    const person = people.get(row.employeeId);
    if (person === undefined || row.requestId === null || row.state === 'pending') continue;
    const type = door.setup.types.get(row.typeId);
    if (type === undefined) continue;
    const own = person.id === me.id;
    const shown = own || !type.discreet;
    const title = own ? (names.get(type.id) ?? TIME_OFF) : `${person.name}: ${shown ? (names.get(type.id) ?? TIME_OFF) : TIME_OFF}`;
    const key = shown ? `type-${type.id}` : 'hidden';
    const group = `${person.id}\u0000${key}`;
    const one = held.get(group) ?? { person: person.id, own, title, key, days: new Map<string, Set<string>>() };
    const halves = one.days.get(row.day) ?? new Set<string>();
    halves.add(row.part === 'pm' ? 'pm' : 'am');
    one.days.set(row.day, halves);
    held.set(group, one);
  }

  // Whole days next to each other are one entry; a half day is an entry of its own.
  const lines: LeaveFeedLine[] = [];
  for (const one of held.values()) {
    let run: LeaveFeedLine | null = null;
    for (const day of [...one.days.keys()].sort()) {
      const part = partOf(one.days.get(day)!);
      if (run !== null && part === 'full' && run.part === 'full' && core.addDays(run.last, 1) === day) {
        run.last = day;
        continue;
      }
      run = { person: one.person, own: one.own, title: one.title, first: day, last: day, part, key: one.key };
      lines.push(run);
    }
  }
  lines.sort((a, b) => (a.first !== b.first ? (a.first < b.first ? -1 : 1) : a.own !== b.own ? (a.own ? -1 : 1) : a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
  return { from, to, lines: lines.slice(0, LEAVE_FEED_MAX_ENTRIES) };
}
