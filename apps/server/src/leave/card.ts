// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CARD: one request, as the person asking may read it. Everyone gets the
 * name, the dates, the days and the note. A cover or the next person up gets
 * `fits`, the same for every type, and never a type, a balance or an event:
 * an absence that moves no balance is not annual leave, so even a balance
 * line would say what kind of leave it is.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../crud/mask.js';
import { dayOf, instantOf } from '../crud/states.js';
import { awayFactsFor, deciderRequestOf, roleOf, type DoorFacts, type DoorRole } from './door-facts.js';
import { countFactsOf, todayOf, virtualYear, type LeavePerson, type LeaveTypeFacts } from './facts.js';
import { replayDays, replayLots } from './replay-input.js';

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
  proposal?: { first_day: string; last_day: string; first_part: string; last_part: string };
  note?: string;
  noteNeeded?: true;
  type?: { id: string; code: string };
  label?: 'Time off';
  balance?: { year: number; before: number; after: number }[];
  alsoAway?: { name: string; days: string[] }[];
  events?: { kind: string; at: string | null; as_role: string | null; from_state: string | null; to_state: string | null; data: Record<string, unknown> | null }[];
}

const word = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));
const partOf = (value: unknown): core.PartChoice => (value === 'am' || value === 'pm' ? value : 'full');

/** A discreet type reaches a manager only for days since they became this person's manager. */
export function showsType(as: DoorRole, type: LeaveTypeFacts, person: LeavePerson, row: Row): boolean {
  if (as === 'person' || as === 'hr') return true;
  if (as !== 'manager') return false;
  if (!type.discreet) return true;
  const first = dayOf(row['first_day']);
  return first !== null && person.managerSince !== null && first >= person.managerSince;
}

/** The change waiting on this request, if one is. */
export function proposalOf(row: Row): LeaveCard['proposal'] | undefined {
  const [first, last] = [dayOf(row['proposal_first_day']), dayOf(row['proposal_last_day'])];
  return first === null || last === null ? undefined : { first_day: first, last_day: last, first_part: partOf(row['proposal_first_part']), last_part: partOf(row['proposal_last_part']) };
}

/** Whether what it asks for fits, and the balance either side of it. A type with no balance always fits. */
export async function figuresOf(door: DoorFacts, row: Row, person: LeavePerson, type: LeaveTypeFacts): Promise<Pick<LeaveCard, 'fits' | 'balance'>> {
  if (!type.isBalance) return { fits: true };
  const id = String(row['id']);
  const stored = (await door.kept.days(person.id)).filter((one) => one.typeId === type.id);
  const own = stored.filter((one) => one.requestId === id && core.isCharged({ live: one.live, state: one.state, returnedAt: one.returnedAt === null ? null : String(one.returnedAt) }));
  const proposal = proposalOf(row);
  let asks = own.map((one) => ({ day: one.day, part: one.part, units: one.units }));
  let readable = true;
  if (proposal !== undefined) {
    const count = core.countDays(countFactsOf(door.setup, person.id), proposal.first_day, proposal.last_day, partOf(proposal.first_part), partOf(proposal.last_part));
    readable = count.unconfirmed === undefined;
    asks = count.days.flatMap((one) => one.parts.map((part) => ({ day: one.day, part: part.part, units: part.units })));
  }
  const first = dayOf(row['first_day']);
  const years = [...new Set([...asks.map((one) => core.yearOf(one.day)), ...(first === null ? [] : [core.yearOf(first)])])].sort((a, b) => a - b);
  const lots = await door.kept.lots(person.id, type.id);
  const entries = await door.kept.entries(lots.map((lot) => lot.id));
  const input = { lots: replayLots(lots, entries), days: replayDays(stored), today: todayOf(door.setup, person.id), openYear: virtualYear(door.setup, person.id, type), alsoYears: years };
  const replaces = own.map((one) => one.id);
  const before = core.leaveState({ ...input, draft: { days: [], replaces } });
  const after = core.leaveState({ ...input, draft: { days: asks, replaces } });
  const leftIn = (state: core.LeaveStanding, year: number): number => state.years.find((one) => one.year === year)?.left ?? 0;
  return { fits: readable && after.fits, balance: years.map((year) => ({ year, before: leftIn(before, year), after: leftIn(after, year) })) };
}

/** Who else is away on these days, in the away answer's words, without the person themselves. */
async function alsoAwayOf(door: DoorFacts, row: Row, person: LeavePerson): Promise<NonNullable<LeaveCard['alsoAway']>> {
  const [first, last] = [dayOf(row['first_day']), dayOf(row['last_day'])];
  if (door.me === null || first === null || last === null) return [];
  const today = todayOf(door.setup, door.me.id);
  // The away answer looks a set distance either way, so a card asks for what falls inside it.
  const from = first < core.addDays(today, -core.AWAY_DAYS_BACK) ? core.addDays(today, -core.AWAY_DAYS_BACK) : first;
  const furthest = [core.addDays(today, core.AWAY_DAYS_AHEAD), core.addDays(from, core.AWAY_MAX_SPAN), last].sort()[0]!;
  if (from > furthest) return [];
  const answer = core.awayFor(door.me.id, from, furthest, await awayFactsFor(door, from, furthest));
  if (answer.refused === true) return [];
  return answer.rows.filter((one) => one.person !== person.id).map((one) => ({ name: one.name, days: one.days.map((day) => day.day) }));
}

/** The moves this person can make now. */
export function mayOf(door: DoorFacts, as: DoorRole, row: Row, answer: core.Deciders, signer: string | undefined): Pick<LeaveCard, 'may' | 'noteNeeded'> {
  const status = String(row['status']);
  const changing = proposalOf(row) !== undefined;
  if (as === 'person') return { may: status === 'pending' ? ['cancel'] : status === 'approved' ? (changing ? ['withdraw'] : ['withdraw', 'change']) : [] };
  if (!answer.open || !answer.decision) return { may: [] };
  const moves = changing ? ['approve-change', 'decline-change'] : ['approve', 'decline'];
  if (door.me !== null && answer.who.includes(door.me.id)) return { may: moves };
  // HR outside those named may step in, with a reason, unless they already signed the first step.
  return door.isHr && signer !== door.userId ? { may: moves, noteNeeded: true } : { may: [] };
}

function eventOf(row: Row): NonNullable<LeaveCard['events']>[number] {
  const at = instantOf(row['at']);
  let data: unknown = row['data'] ?? null;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data) as unknown;
    } catch {
      data = null;
    }
  }
  return { kind: String(row['kind']), at: at === null ? null : new Date(at).toISOString(), as_role: word(row['as_role']), from_state: word(row['from_state']), to_state: word(row['to_state']), data: data !== null && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null };
}

/** One request's card for the person asking, or null for somebody it is none of the business of. */
export async function cardFor(door: DoorFacts, row: Row): Promise<LeaveCard | null> {
  const id = String(row['id']);
  const signers = await door.kept.firstSigners([id]);
  const held = deciderRequestOf(door, row, signers);
  if (held === null) return null;
  const answer = core.decidersOf(held.request, held.facts);
  const as = roleOf(door, held.person, answer);
  if (as === null) return null;
  const { person, type } = held;
  const shown = showsType(as, type, person, row);
  const { fits, balance } = await figuresOf(door, row, person, type);
  const at = instantOf(row['updated_at']);
  const note = await door.kept.noteOf(id);
  const proposal = proposalOf(row);
  return {
    id,
    as,
    status: String(row['status']),
    step: row['step'] === null || row['step'] === undefined ? null : Number(row['step']),
    name: person.name,
    first_day: dayOf(row['first_day']),
    last_day: dayOf(row['last_day']),
    first_part: word(row['first_part']),
    last_part: word(row['last_part']),
    units: Number(row['units'] ?? 0),
    updated_at: at === null ? null : new Date(at).toISOString(),
    fits,
    ...mayOf(door, as, row, answer, signers.get(id)),
    ...(proposal === undefined ? {} : { proposal }),
    ...(note === null ? {} : { note }),
    // A hidden type hides its balance too: having none would say which kind of leave it is.
    ...(shown ? { type: { id: type.id, code: type.code }, ...(balance === undefined ? {} : { balance }) } : { label: 'Time off' as const }),
    ...(as === 'person' ? {} : { alsoAway: await alsoAwayOf(door, row, person) }),
    ...(as === 'person' || as === 'hr' ? { events: (await door.kept.eventsOf(id)).map(eventOf) } : {}),
  };
}
