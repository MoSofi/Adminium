// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the leave door knows before it answers anybody: the people, today's
 * covers, who is away, and how the asker stands to one request. Reads only.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../crud/mask.js';
import { dayOf, instantOf } from '../crud/states.js';
import type { WriteTarget } from '../crud/write-context.js';
import type { TableLeaveRule } from '../connections/effective-schema.js';
import { deciderFacts, policyOn, readSetup, todayOf, windowsTouching, type LeavePerson, type LeaveSetup, type LeaveTypeFacts } from './facts.js';
import { keptRows, type DeciderMarks, type KeptRows } from './rows.js';
import type { DoorRole } from './door-types.js';
import type { LeaveAccounts, LeaveDb, LeaveDeps } from './types.js';

/** Everything the door reads once per call. */
export interface DoorFacts {
  db: LeaveDb;
  target: WriteTarget;
  rule: TableLeaveRule;
  setup: LeaveSetup;
  kept: KeptRows;
  accounts: LeaveAccounts;
  facts: core.DeciderFacts;
  /** The asker, as a person of the company, if they are one. */
  me: LeavePerson | null;
  userId: string;
  isHr: boolean;
  /** Whether a person is one of the app's sample people: read once, when first asked. */
  samples(): Promise<(employeeId: string) => boolean>;
}

const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));

/** The people, today's covers and who is away, from one read. Holds nothing. */
export async function loadDoor(db: LeaveDb, target: WriteTarget, rule: TableLeaveRule, userId: string, deps: LeaveDeps): Promise<DoorFacts> {
  const setup = await readSetup(db, rule, deps.now?.() ?? Date.now());
  const kept = keptRows(db, target.view, rule, target.dialect);
  const days = [...setup.people.keys()].map((id) => todayOf(setup, id)).sort();
  const first = days[0] ?? core.dayInZone(setup.now, 'UTC');
  const last = days.at(-1) ?? first;
  const live = await kept.liveBetween(first, last);
  const away = new Set(live.filter((row) => row.state !== 'pending').map((row) => `${row.employeeId}\u0000${row.day}`));
  const byUser = new Map([...setup.people.values()].flatMap((one) => (one.userId === null ? [] : [[one.userId, one.id] as const])));
  const covers = (await kept.coversBetween(first, last)).flatMap((row) => {
    const [forId, coverId] = [byUser.get(row.forUserId), byUser.get(row.coverUserId)];
    return forId === undefined || coverId === undefined ? [] : [{ forId, coverId, from: row.from, to: row.to }];
  });
  const accounts = await deps.accounts(target.connectionId, target.table.id);
  const facts = deciderFacts(setup, accounts, covers, (id, day) => away.has(`${id}\u0000${day}`));
  const myId = byUser.get(userId);
  let samples: Promise<(employeeId: string) => boolean> | null = null;
  const readSamples = async (): Promise<(employeeId: string) => boolean> => {
    const people = target.view.table(rule.tables.people);
    if (deps.samplePeople !== undefined) return deps.samplePeople(db, target.connectionId, people);
    const found = new Set<string>();
    for (const id of setup.people.keys()) if (await deps.isSamplePerson(db, target.connectionId, people, id)) found.add(id);
    return (id) => found.has(id);
  };
  return {
    db,
    target,
    rule,
    setup,
    kept,
    accounts,
    facts,
    me: myId === undefined ? null : (setup.people.get(myId) ?? null),
    userId,
    isHr: accounts.hr.has(userId),
    samples: () => (samples ??= readSamples()),
  };
}

/**
 * The day a wait is counted from: when it was asked, or when requests for its
 * days closed. A change waiting on approved leave is its own ask: its wait
 * counts from when the change was asked, over the days it asks for.
 */
function waitFromOf(door: Pick<DoorFacts, 'setup'>, row: Row, person: LeavePerson, changeAsked: number | undefined): string {
  const today = todayOf(door.setup, person.id);
  const change = dayOf(row['proposal_first_day']) !== null;
  const asked = change ? (changeAsked ?? null) : instantOf(row['asked_at']);
  const zone = (person.locationId === null ? undefined : door.setup.zones.get(person.locationId)) ?? 'UTC';
  let from = asked === null ? today : core.dayInZone(asked, zone);
  const [first, last] = change ? [dayOf(row['proposal_first_day']), dayOf(row['proposal_last_day'])] : [dayOf(row['first_day']), dayOf(row['last_day'])];
  if (first !== null && last !== null && first <= last) {
    for (const limit of windowsTouching(door.setup.limits, person.departmentId, core.daysFrom(first, last))) {
      if (limit.closesOn !== null && limit.closesOn !== undefined && limit.closesOn > from) from = limit.closesOn;
    }
  }
  return from;
}

/** A stored request in the words of `decidersOf`, with the first step's signer if it has one. */
export function deciderRequestOf(door: Pick<DoorFacts, 'setup' | 'facts'>, row: Row, signers: DeciderMarks): { request: core.DeciderRequest; person: LeavePerson; type: LeaveTypeFacts; facts: core.DeciderFacts } | null {
  const person = door.setup.people.get(text(row['employee_id']) ?? '');
  const type = door.setup.types.get(text(row['leave_type_id']) ?? '');
  if (person === undefined || type === undefined) return null;
  const first = dayOf(row['first_day']);
  const policy = first === null ? null : policyOn(door.setup, person.id, first);
  const units = Number(row['units'] ?? 0);
  const signerUser = signers.get(String(row['id']));
  const signer = signerUser === undefined ? null : ([...door.setup.people.values()].find((one) => one.userId === signerUser)?.id ?? null);
  const request: core.DeciderRequest = {
    personId: person.id,
    status: String(row['status']),
    step: row['step'] === null || row['step'] === undefined ? null : Number(row['step']),
    discreet: type.discreet,
    twoSteps: policy?.thresholdDays !== null && policy?.thresholdDays !== undefined && units > policy.thresholdDays * core.UNITS_PER_DAY,
    firstSignerId: signer,
    waitFrom: waitFromOf(door, row, person, signers.changeAsked.get(String(row['id']))),
    hasProposal: dayOf(row['proposal_first_day']) !== null,
  };
  return { request, person, type, facts: { ...door.facts, waitDays: policy?.waitDays } };
}

/** How the asker stands to a request, or null for somebody it is none of the business of. */
export function roleOf(door: Pick<DoorFacts, 'me' | 'isHr'>, person: LeavePerson, answer: core.Deciders): DoorRole | null {
  const me = door.me;
  if (me?.id === person.id) return 'person';
  if (door.isHr) return 'hr';
  if (me === null) return null;
  if (me.id === person.managerId) return 'manager';
  if (!answer.who.includes(me.id)) return null;
  return answer.why === 'cover' ? 'cover' : 'next-up';
}

/** The away answer's facts for a window: no type leaves here, only whether it is discreet. */
export async function awayFactsFor(door: DoorFacts, from: string, to: string): Promise<core.AwayFacts> {
  const todays = [...door.setup.people.keys()].map((id) => todayOf(door.setup, id)).sort();
  const start = todays[0] !== undefined && todays[0] < from ? todays[0] : from;
  const live = await door.kept.liveBetween(start, to);
  const people = new Map<string, core.AwayPerson>([...door.setup.people.values()].map((one) => [one.id, { id: one.id, name: one.name, listed: one.listed, team: one.departmentId, location: one.locationId, managerId: one.managerId }]));
  const rows = live.map((row) => ({ personId: row.employeeId, day: row.day, part: row.part === 'pm' ? ('pm' as const) : ('am' as const), live: true, state: row.state, hasRequest: row.requestId !== null, discreet: door.setup.types.get(row.typeId)?.discreet === true }));
  return { people, rows, covers: door.facts.covers, todayOf: door.facts.todayOf, isWorking: door.facts.isWorking };
}
