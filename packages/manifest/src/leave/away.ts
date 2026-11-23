// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `awayFor`: THE ONE ANSWER a colleague gets about who is away. Every row has
 * the same shape: a name, "Away", and the days. No type, no reason and no
 * return date.
 *
 * While somebody is away they show only up to today, whatever the type, so a
 * running absence never gives its end away. Leave that has not started still
 * shows, unless its type is discreet. "Today" is the absent person's own.
 */
import { addDays, daysBetween, type CivilDay } from './civil.js';
import type { DayPart } from './count.js';

/** The furthest back and ahead a colleague can look, and the longest window. */
export const AWAY_DAYS_BACK = 7;
export const AWAY_DAYS_AHEAD = 60;
export const AWAY_MAX_SPAN = 30;

export interface AwayPerson {
  id: string;
  name: string;
  listed: boolean;
  team: string | null;
  location: string | null;
  managerId: string | null;
}

export interface AwayRow {
  personId: string;
  day: CivilDay;
  part: DayPart;
  live: boolean;
  state: string;
  /** A row with no request is a public holiday inside an allowance: nobody is away for it. */
  hasRequest: boolean;
  /** Read to apply the rule; never answered. */
  discreet: boolean;
}

export interface AwayFacts {
  people: ReadonlyMap<string, AwayPerson>;
  rows: readonly AwayRow[];
  covers: readonly { forId: string; coverId: string; from: CivilDay; to: CivilDay }[];
  todayOf: (id: string) => CivilDay;
  isWorking: (id: string, day: CivilDay) => boolean;
}

export interface AwayLine {
  person: string;
  name: string;
  label: 'Away';
  days: { day: CivilDay; parts: DayPart[] }[];
}

export type AwayAnswer = { refused: true; rows: [] } | { refused?: undefined; from: CivilDay; to: CivilDay; rows: AwayLine[] };

const counts = (row: AwayRow): boolean => row.live && row.hasRequest && row.state !== 'pending';

/** The days after today that belong to an absence running today: colleagues never see them. */
function runningAhead(id: string, rows: readonly AwayRow[], facts: AwayFacts): Set<CivilDay> {
  const live = new Set(rows.filter(counts).map((row) => row.day));
  const out = new Set<CivilDay>();
  const today = facts.todayOf(id);
  if (!live.has(today)) return out;
  let day = addDays(today, 1);
  for (let steps = 0; steps < 400; steps += 1, day = addDays(day, 1)) {
    if (live.has(day)) out.add(day);
    else if (facts.isWorking(id, day)) break;
  }
  return out;
}

/** Who is away in a window, as this viewer may be told. */
export function awayFor(viewerId: string, from: CivilDay, to: CivilDay, facts: AwayFacts): AwayAnswer {
  const viewer = facts.people.get(viewerId);
  if (viewer === undefined) return { refused: true, rows: [] };
  const today = facts.todayOf(viewerId);
  if (from > to || from < addDays(today, -AWAY_DAYS_BACK) || to > addDays(today, AWAY_DAYS_AHEAD) || daysBetween(from, to) > AWAY_MAX_SPAN) return { refused: true, rows: [] };

  const byPerson = new Map<string, AwayRow[]>();
  for (const row of facts.rows) byPerson.set(row.personId, [...(byPerson.get(row.personId) ?? []), row]);
  const covering = (person: AwayPerson): boolean =>
    person.managerId !== null && facts.covers.some((cover) => cover.coverId === viewerId && cover.forId === person.managerId && cover.from <= facts.todayOf(cover.forId) && facts.todayOf(cover.forId) <= cover.to);
  const sameGroup = (a: string | null, b: string | null): boolean => a !== null && a === b;

  const rows: AwayLine[] = [];
  for (const person of facts.people.values()) {
    if (person.id === viewerId || !person.listed) continue;
    if (!sameGroup(person.team, viewer.team) && !sameGroup(person.location, viewer.location) && !covering(person)) continue;
    const theirs = byPerson.get(person.id) ?? [];
    const theirToday = facts.todayOf(person.id);
    const ahead = runningAhead(person.id, theirs, facts);
    const days = new Map<CivilDay, DayPart[]>();
    for (const row of theirs) {
      if (!counts(row) || row.day < from || row.day > to) continue;
      if ((row.discreet && row.day > theirToday) || ahead.has(row.day)) continue;
      days.set(row.day, [...(days.get(row.day) ?? []), row.part]);
    }
    if (days.size === 0) continue;
    rows.push({
      person: person.id,
      name: person.name,
      label: 'Away',
      days: [...days.keys()].sort().map((day) => ({ day, parts: [...days.get(day)!].sort() })),
    });
  }
  return { from, to, rows };
}
