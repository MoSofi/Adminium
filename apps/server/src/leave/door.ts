// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE DOOR'S FIXED ANSWERS. A manager, a cover and the next person up
 * hold no row of anybody's leave: they read what this file works out for them,
 * in shapes that are fixed by who is asking. A field somebody may not have is
 * absent, never empty with a reason.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../crud/mask.js';
import { dayOf, instantOf } from '../crud/states.js';
import type { WriteTarget } from '../crud/write-context.js';
import type { TableLeaveRule } from '../connections/effective-schema.js';
import { deciderFacts, policyOn, readSetup, todayOf, windowsTouching, type LeavePerson, type LeaveSetup, type LeaveTypeFacts } from './facts.js';
import { keptRows, type KeptRows } from './rows.js';
import type { LeaveAccounts, LeaveDb, LeaveDeps } from './types.js';

/** How somebody stands to one request. */
export type DoorRole = 'person' | 'manager' | 'cover' | 'next-up' | 'hr';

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
  return { db, target, rule, setup, kept, accounts, facts, me: myId === undefined ? null : (setup.people.get(myId) ?? null), userId, isHr: accounts.hr.has(userId) };
}

/** The day a wait is counted from: when it was asked, or when requests for its days closed. */
function waitFromOf(door: DoorFacts, row: Row, person: LeavePerson): string {
  const today = todayOf(door.setup, person.id);
  const asked = instantOf(row['asked_at']);
  const zone = (person.locationId === null ? undefined : door.setup.zones.get(person.locationId)) ?? 'UTC';
  let from = asked === null ? today : core.dayInZone(asked, zone);
  const [first, last] = [dayOf(row['first_day']), dayOf(row['last_day'])];
  if (first !== null && last !== null && first <= last) {
    for (const limit of windowsTouching(door.setup.limits, person.departmentId, core.daysFrom(first, last))) {
      if (limit.closesOn !== null && limit.closesOn !== undefined && limit.closesOn > from) from = limit.closesOn;
    }
  }
  return from;
}

/** A stored request in the words of `decidersOf`, with the first step's signer if it has one. */
export function deciderRequestOf(door: DoorFacts, row: Row, signers: ReadonlyMap<string, string>): { request: core.DeciderRequest; person: LeavePerson; type: LeaveTypeFacts; facts: core.DeciderFacts } | null {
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
    waitFrom: waitFromOf(door, row, person),
    hasProposal: dayOf(row['proposal_first_day']) !== null,
  };
  return { request, person, type, facts: { ...door.facts, waitDays: policy?.waitDays } };
}

/** How the asker stands to a request, or null for somebody it is none of the business of. */
export function roleOf(door: DoorFacts, person: LeavePerson, answer: core.Deciders): DoorRole | null {
  const me = door.me;
  if (me?.id === person.id) return 'person';
  if (door.isHr) return 'hr';
  if (me === null) return null;
  if (me.id === person.managerId) return 'manager';
  if (!answer.who.includes(me.id)) return null;
  return answer.why === 'cover' ? 'cover' : 'next-up';
}

export interface LeaveDoor {
  /** Who decides this request now, by account. */
  deciders(target: WriteTarget, rule: TableLeaveRule, userId: string, row: Row): Promise<{ step: number | null; who: { userId: string; as: DoorRole }[]; recordable: boolean } | null>;
}

export function createLeaveDoor(deps: LeaveDeps): LeaveDoor {
  return {
    async deciders(target, rule, userId, row) {
      const door = await loadDoor(target.db, target, rule, userId, deps);
      const signers = await door.kept.firstSigners([String(row['id'])]);
      const held = deciderRequestOf(door, row, signers);
      if (held === null) return null;
      const answer = core.decidersOf(held.request, held.facts);
      const who = answer.who.flatMap((id) => {
        const one = door.setup.people.get(id);
        if (one?.userId === null || one?.userId === undefined) return [];
        const as: DoorRole = id === held.person.managerId ? 'manager' : answer.why === 'cover' ? 'cover' : door.accounts.hr.has(one.userId) ? 'hr' : 'next-up';
        return [{ userId: one.userId, as }];
      });
      return { step: answer.step, who, recordable: answer.recordable === true };
    },
  };
}
