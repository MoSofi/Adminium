// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CARD: one request, as the person asking may read it. Everyone gets the
 * name, the dates and the days. What the person wrote in their own words (the
 * note, a change's reason) goes only to those who may see the type: the
 * person, a manager on days since they became it, and HR. Free text can say
 * what a hidden type hides. A cover or the next person up gets
 * `fits`, the same for every type, and never a type, a balance or an event:
 * an absence that moves no balance is not annual leave, so even a balance
 * line would say what kind of leave it is. Nor may its state or its moves say
 * it: to anybody the type is hidden from, a sick report reads `away`, exactly
 * as approved leave of a hidden discreet type does.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../crud/mask.js';
import { dayOf, instantOf } from '../crud/states.js';
import { awayFactsFor, deciderRequestOf, roleOf, type DoorFacts } from './door-facts.js';
import type { DoorRole, LeaveCard, QueueWhy } from './door-types.js';
import { countFactsOf, todayOf, virtualYear, type LeavePerson, type LeaveTypeFacts } from './facts.js';
import { replayDays, replayLots } from './replay-input.js';
import type { DeciderMarks } from './rows.js';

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

/**
 * The states a sickness or a recording makes: they would say sick to somebody
 * the type is hidden from. An ended report is `closed`, which a leaving run
 * makes too, of any request.
 */
const SAYS_SICK: ReadonlySet<string> = new Set(['reported', 'recorded', 'closed']);

/**
 * Whether a request reads `away` to this person: the type is hidden from them,
 * and its state would tell a sickness from leave. A discreet type's approval
 * reads the same, so a sick report and approved leave of a hidden type are one.
 */
export const readsAway = (shown: boolean, type: LeaveTypeFacts, status: string): boolean => !shown && (SAYS_SICK.has(status) || (status === 'approved' && type.discreet));

/** The states a card that reads `away` stands for: a move sent with `away` seen is held to the one stored. */
const AWAY_STANDS_FOR: ReadonlySet<string> = new Set(['approved', ...SAYS_SICK]);

/** The state a move was seen in, as stored: `away` is whichever of its states the request is in. */
export const seenStatusOf = (seen: string, stored: unknown): string => (seen === 'away' && AWAY_STANDS_FOR.has(String(stored)) ? String(stored) : seen);

/** A proposal to give the request up is kept as a first day with no last: no days at all. */
export const isCancelAsked = (row: Row): boolean => dayOf(row['proposal_first_day']) !== null && dayOf(row['proposal_last_day']) === null;

/** A change waiting, as somebody the type is hidden from reads it: never in the person's own words. */
export const proposalFor = (proposal: LeaveCard['proposal'], shown: boolean): LeaveCard['proposal'] => (proposal === undefined || shown ? proposal : { ...proposal, reason: null });

/** The change waiting on this request, if one is, from the request alone: its reason and when it was asked are on its events. */
export function proposalOf(row: Row): LeaveCard['proposal'] | undefined {
  const [first, last] = [dayOf(row['proposal_first_day']), dayOf(row['proposal_last_day'])];
  if (first === null) return undefined;
  if (last === null) return { kind: 'cancel', cancel: true, first_day: null, last_day: null, first_part: null, last_part: null, reason: null, askedAt: null };
  return { kind: 'change', first_day: first, last_day: last, first_part: partOf(row['proposal_first_part']), last_part: partOf(row['proposal_last_part']), reason: null, askedAt: null };
}

/** The events a change is asked with, by the kind of change each asks for. The newest holds the person's reason. */
const ASKED_EVENTS: ReadonlyMap<string, NonNullable<LeaveCard['proposal']>['kind']> = new Map([
  ['change-asked', 'change'],
  ['cancel-asked', 'cancel'],
  ['back-early-asked', 'back-early'],
]);

/** The change waiting, said as what it asks for, with the reason the person gave and when they asked. */
export async function proposalAsked(door: Pick<DoorFacts, 'kept'>, row: Row): Promise<LeaveCard['proposal'] | undefined> {
  const proposal = proposalOf(row);
  if (proposal === undefined) return undefined;
  const asked = (await door.kept.eventsOf(String(row['id']))).filter((one) => ASKED_EVENTS.has(String(one['kind']))).at(-1);
  if (asked === undefined) return proposal;
  const event = eventOf(asked);
  const reason = event.data?.['reason'];
  // A request given up has no days, whatever the newest event said.
  const kind = proposal.kind === 'cancel' ? 'cancel' : ASKED_EVENTS.get(event.kind) === 'back-early' ? 'back-early' : 'change';
  return { ...proposal, kind, reason: typeof reason === 'string' && reason.trim() !== '' ? reason : null, askedAt: event.at };
}

/** When the person asked, as an instant. */
export function askedAtOf(row: Row): string | null {
  const at = instantOf(row['asked_at']);
  return at === null ? null : new Date(at).toISOString();
}

/** Why a request waits for this person, in the decide verb's own reading of who they are to it; null when it does not. */
export function whyOf(door: Pick<DoorFacts, 'me' | 'isHr'>, person: LeavePerson, answer: core.Deciders): QueueWhy | null {
  if (door.me === null || !answer.decision || !answer.who.includes(door.me.id)) return null;
  if (door.me.id === person.managerId) return 'decider';
  if (answer.why === 'cover') return 'cover';
  return door.isHr ? 'hr' : 'next-up';
}

/**
 * Whether this person's approval now would be the first of two steps, worked
 * out as the decide verb works it out: a second signer who can be reached.
 */
export function secondStepOf(door: Pick<DoorFacts, 'me'>, row: Row, held: { request: core.DeciderRequest; facts: core.DeciderFacts }, why: QueueWhy | null): boolean {
  const { request, facts } = held;
  if (door.me === null || why === null || request.status !== 'pending' || request.step === 2 || request.twoSteps !== true || proposalOf(row) !== undefined) return false;
  const after = core.afterFirstStep(request, door.me.id, why === 'cover' ? 'cover' : why === 'decider' ? 'manager' : 'hr', facts);
  if (after.steps === 1) return false;
  return core.decidersOf({ ...request, step: 2, firstSignerId: door.me.id }, facts).who.length > 0;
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
  if (proposal?.kind === 'cancel') asks = [];
  else if (proposal !== undefined) {
    const count = core.countDays(countFactsOf(door.setup, person.id), proposal.first_day!, proposal.last_day!, partOf(proposal.first_part), partOf(proposal.last_part));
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
  const mine = (id: string): boolean => door.me !== null && door.setup.people.get(id)?.managerId === door.me.id;
  return answer.rows.filter((one) => one.person !== person.id).map((one) => ({ name: one.name, days: one.days.map((day) => day.day), ...(mine(one.person) ? { mine: true as const } : {}) }));
}

/** Who the card is worked out for: the asker, as a person of the company if they are one. */
export type CardAsker = Pick<DoorFacts, 'me' | 'isHr' | 'userId'>;

/** The decisions this person can make now: what a queue line or a contested row offers. */
export function mayOf(door: CardAsker, as: DoorRole, row: Row, answer: core.Deciders, signer: string | undefined): Pick<LeaveCard, 'may' | 'noteNeeded'> {
  const status = String(row['status']);
  const changing = proposalOf(row) !== undefined;
  if (as === 'person') return { may: status === 'pending' ? ['cancel'] : status === 'approved' ? (changing ? ['withdraw'] : ['withdraw', 'change']) : [] };
  if (!answer.open || !answer.decision) return { may: [] };
  const moves = changing ? ['approve-change', 'decline-change'] : ['approve', 'decline'];
  if (door.me !== null && answer.who.includes(door.me.id)) return { may: moves };
  // HR outside those named may step in, with a reason, unless they already signed the first step.
  return door.isHr && signer !== door.userId ? { may: moves, noteNeeded: true } : { may: [] };
}

/** Who approved a request as it stands, and as whom. */
export type Approver = { userId: string; asRole: string | null } | undefined;

/**
 * Whether the asker signed the approval this request stands on, and it has
 * not started: they keep its card, to take the approval back with a reason.
 */
function signedApproval(door: CardAsker, row: Row, approver: Approver, today: string): boolean {
  const first = dayOf(row['first_day']);
  return row['status'] === 'approved' && approver !== undefined && approver.userId === door.userId && first !== null && first > today;
}

/** How the one who signed an approval stands to it once it is nobody's to decide: as they decided it. */
function roleAs(door: CardAsker, person: LeavePerson, answer: core.Deciders, row: Row, approver: Approver, today: string): DoorRole | null {
  const as = roleOf(door, person, answer);
  if (as !== null || !signedApproval(door, row, approver, today)) return as;
  return approver?.asRole === 'cover' ? 'cover' : 'next-up';
}

/** The states approval or a report can be taken back from. */
const WITHDRAWABLE: ReadonlySet<string> = new Set(['approved', 'reported', 'recorded']);
/** The states a sickness's displaced days can be handed back in. */
const RETURNABLE: ReadonlySet<string> = new Set(['reported', 'closed', 'recorded']);

/**
 * Every move this person can make now: the decisions, and the rest of what the
 * card offers. Each verb is refused unless the card it answers to names it.
 */
export function movesOf(door: CardAsker, as: DoorRole, row: Row, held: { request: core.DeciderRequest; person: LeavePerson; type: LeaveTypeFacts; facts: core.DeciderFacts; today: string }, answer: core.Deciders, signer: string | undefined, approver: Approver): Pick<LeaveCard, 'may' | 'noteNeeded'> {
  const status = String(row['status']);
  // Somebody the type is hidden from is offered nothing a sickness alone has.
  const hidden = !showsType(as, held.type, held.person, row);
  if (as === 'person') {
    if (status === 'pending') return { may: ['cancel'] };
    // Approved leave is given up by asking, until it starts: never withdrawn by the person.
    const first = dayOf(row['first_day']);
    if (status === 'approved') return { may: proposalOf(row) !== undefined ? [] : first !== null && first > held.today ? ['change', 'back-early', 'ask-cancel'] : ['change', 'back-early'] };
    return { may: status === 'reported' ? ['sick-extend', 'sick-end'] : [] };
  }
  const decisions = mayOf(door, as, row, answer, signer);
  const more: string[] = [];
  // A report is the person's, their manager's or HR's to move on: never a cover's.
  if (status === 'reported' && !hidden && (as === 'manager' || as === 'hr')) more.push('sick-extend', 'sick-end');
  // An approval is taken back by whoever signed it, until the leave starts, or by HR.
  // A report or a recorded absence by whoever would decide it, were it waiting, and may see its type, or by HR.
  const deciding = (): boolean => door.me !== null && !hidden && core.decidersOf({ ...held.request, status: 'pending', step: 1, hasProposal: false }, held.facts).who.includes(door.me.id);
  const withdraws = status === 'approved' ? door.isHr || signedApproval(door, row, approver, held.today) : WITHDRAWABLE.has(status) && (door.isHr || deciding());
  if (withdraws) more.push('withdraw');
  if (door.isHr && held.type.code === 'sick' && RETURNABLE.has(status)) more.push('confirm-return');
  return { ...decisions, may: [...decisions.may, ...more] };
}

/**
 * How this person stands to a request and what its card offers them, or null
 * for somebody it is none of the business of. The card and every verb read this.
 */
export function offerOf(door: CardAsker & Pick<DoorFacts, 'setup' | 'facts'>, row: Row, signers: DeciderMarks, approvers: ReadonlyMap<string, NonNullable<Approver>>): ({ as: DoorRole } & Pick<LeaveCard, 'may' | 'noteNeeded'>) | null {
  const held = deciderRequestOf(door, row, signers);
  if (held === null) return null;
  const answer = core.decidersOf(held.request, held.facts);
  const today = todayOf(door.setup, held.person.id);
  const approver = approvers.get(String(row['id']));
  const as = roleAs(door, held.person, answer, row, approver, today);
  if (as === null) return null;
  return { as, ...movesOf(door, as, row, { ...held, today }, answer, signers.get(String(row['id'])), approver) };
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
  const signers = await door.kept.deciderMarks([id]);
  const held = deciderRequestOf(door, row, signers);
  if (held === null) return null;
  const answer = core.decidersOf(held.request, held.facts);
  const today = todayOf(door.setup, held.person.id);
  const approver = (await door.kept.approvers([id])).get(id);
  const as = roleAs(door, held.person, answer, row, approver, today);
  if (as === null) return null;
  const { person, type } = held;
  const shown = showsType(as, type, person, row);
  const { fits, balance } = await figuresOf(door, row, person, type);
  const at = instantOf(row['updated_at']);
  const note = shown ? await door.kept.noteOf(id) : null;
  const proposal = proposalFor(await proposalAsked(door, row), shown);
  const why = as === 'person' ? null : whyOf(door, person, answer);
  const moves = movesOf(door, as, row, { ...held, today }, answer, signers.get(id), approver);
  // Away, and nothing to do on it: when it was asked or last moved would say reported or booked ahead.
  const away = readsAway(shown, type, String(row['status']));
  const stamps = !away || moves.may.length > 0;
  return {
    id,
    as,
    status: away ? 'away' : String(row['status']),
    step: row['step'] === null || row['step'] === undefined ? null : Number(row['step']),
    name: person.name,
    first_day: dayOf(row['first_day']),
    last_day: dayOf(row['last_day']),
    first_part: word(row['first_part']),
    last_part: word(row['last_part']),
    units: Number(row['units'] ?? 0),
    updated_at: at === null || !stamps ? null : new Date(at).toISOString(),
    fits: away || fits,
    ...moves,
    askedAt: stamps ? askedAtOf(row) : null,
    ...(why === null ? {} : { why }),
    ...(secondStepOf(door, row, held, why) ? { secondStep: true as const } : {}),
    ...(proposal === undefined ? {} : { proposal }),
    ...(note === null ? {} : { note }),
    // A hidden type hides its balance too: having none would say which kind of leave it is.
    ...(shown ? { type: { id: type.id, code: type.code }, ...(balance === undefined ? {} : { balance }) } : { label: 'Time off' as const }),
    ...(as === 'person' ? {} : { alsoAway: await alsoAwayOf(door, row, person) }),
    ...(as === 'person' || as === 'hr' ? { events: (await door.kept.eventsOf(id)).map(eventOf) } : {}),
  };
}
