// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT ONE PERSON'S LEAVE FEED HOLDS: their own days, exactly as a colleague
 * is told of them by `awayFor`, and nothing else. Every entry is "Away".
 *
 *  - Leave that has not started shows; a running absence stops at today,
 *    whatever its type; a discreet type shows only from its first day.
 *  - No type, no reason, no state, no return date and no link, so a sick day
 *    and a day of holiday read the same. A feed leaves Adminium for a calendar
 *    service, and whoever the person shares that calendar with is a colleague.
 *  - Nobody else's days: not a report's, not a team's, not the company's.
 *
 * It reads its days through `awayFactsFor`, which hands over only whether a
 * type is discreet, so no type has a way in. The window is the colleague
 * answer's own (`AWAY_DAYS_BACK` before the person's today to `AWAY_DAYS_AHEAD`
 * after, in their location's zone), asked in spans it allows.
 */
import { leaveCore as core } from '@adminium/manifest';

import { awayFactsFor, type DoorFacts } from './door-facts.js';
import type { LeaveFeedAnswer, LeaveFeedLine, LeaveFeedPart } from './door-types.js';
import { todayOf } from './facts.js';

/** The one title an entry has, in English: the feed writes it in the holder's language (`feed.ts`). */
export const AWAY = 'Away';
/** The colleague who is asking: no person of the company has this id. */
const COLLEAGUE = '\u0000feed-colleague';
/** A group the person and the colleague share when the person has neither a team nor a place. */
const TOGETHER = '\u0000feed-together';

const partOf = (parts: readonly string[]): LeaveFeedPart => (parts.includes('am') && parts.includes('pm') ? 'full' : parts.includes('pm') ? 'pm' : 'am');

/** The holder's feed, or null for somebody who is no person of this company. */
export async function feedFor(door: DoorFacts): Promise<LeaveFeedAnswer | null> {
  const me = door.me;
  if (me === null) return null;
  const today = todayOf(door.setup, me.id);
  const from = core.addDays(today, -core.AWAY_DAYS_BACK);
  const to = core.addDays(today, core.AWAY_DAYS_AHEAD);
  const facts = await awayFactsFor(door, from, to);
  const self = facts.people.get(me.id);
  if (self === undefined) return { from, to, lines: [] };
  // The person beside one colleague of theirs, who stands where they do: the colleague's today is theirs.
  const team = self.team ?? (self.location === null ? TOGETHER : null);
  const asked: core.AwayFacts = {
    ...facts,
    people: new Map([
      [self.id, { ...self, team }],
      [COLLEAGUE, { id: COLLEAGUE, name: '', listed: true, team, location: self.location, managerId: null }],
    ]),
    rows: facts.rows.filter((row) => row.personId === self.id),
    covers: [],
    todayOf: (id) => (id === COLLEAGUE ? facts.todayOf(self.id) : facts.todayOf(id)),
  };
  const days = new Map<string, LeaveFeedPart>();
  for (let start = from; start <= to; start = core.addDays(start, core.AWAY_MAX_SPAN + 1)) {
    const end = core.addDays(start, core.AWAY_MAX_SPAN) < to ? core.addDays(start, core.AWAY_MAX_SPAN) : to;
    const answer = core.awayFor(COLLEAGUE, start, end, asked);
    if (answer.refused === true) continue;
    for (const line of answer.rows) for (const one of line.days) days.set(one.day, partOf(one.parts));
  }

  // Whole days next to each other are one entry; a half day is an entry of its own.
  const lines: LeaveFeedLine[] = [];
  let run: LeaveFeedLine | null = null;
  for (const day of [...days.keys()].sort()) {
    const part = days.get(day)!;
    if (run !== null && part === 'full' && run.part === 'full' && core.addDays(run.last, 1) === day) {
      run.last = day;
      continue;
    }
    run = { person: me.id, own: true, title: AWAY, first: day, last: day, part, key: 'away' };
    lines.push(run);
  }
  return { from, to, lines };
}
