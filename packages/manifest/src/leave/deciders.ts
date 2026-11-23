// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `decidersOf`: THE ONE DEFINITION of who decides a request, worked out at the
 * moment of asking and never stored. The save, the card, the queue, the
 * notices and the Overview all call it.
 *
 * It never names the person themselves, never a cover or a next person up for
 * a discreet type, and never leaves `who` empty while anyone eligible exists.
 * Climbing the managers stops at 8 steps and at a loop.
 */
import { addDays, type CivilDay } from './civil.js';

/** How far up the managers a request may climb. */
export const DECIDER_MAX_STEPS = 8;
/** How many of the manager's working days a request waits before the next person up is asked too. */
export const DEFAULT_WAIT_DAYS = 2;

export interface DeciderPerson {
  id: string;
  /** Holds an account that can sign in now. */
  active: boolean;
  managerId: string | null;
  isHr: boolean;
}

export interface DeciderCover {
  forId: string;
  coverId: string;
  from: CivilDay;
  to: CivilDay;
}

export interface DeciderFacts {
  people: ReadonlyMap<string, DeciderPerson>;
  covers: readonly DeciderCover[];
  /** Whether approved leave has this person away on a day of their own location. */
  isAway: (id: string, day: CivilDay) => boolean;
  /** Whether this is a working day of this person's pattern and location. */
  isWorking: (id: string, day: CivilDay) => boolean;
  /** Today in this person's location. */
  todayOf: (id: string) => CivilDay;
  waitDays?: number | undefined;
}

export interface DeciderRequest {
  personId: string;
  status: string;
  step?: number | null | undefined;
  /** A sick or parental type. */
  discreet: boolean;
  /** The policy asks for a second step on this request. */
  twoSteps?: boolean | undefined;
  /** Who signed step 1. */
  firstSignerId?: string | null | undefined;
  /** The day the wait is counted from: when it was asked, or when requests for its days closed. */
  waitFrom: CivilDay;
  /** An approved request with a change waiting to be decided. */
  hasProposal?: boolean | undefined;
}

export type DeciderWhy = 'closed' | 'reported' | 'hr-step' | 'top' | 'manager' | 'waited' | 'cover' | 'manager-away' | 'manager-away-hr' | 'discreet-hr' | 'discreet-manager' | 'eligible' | 'sole' | 'nobody';

export interface Deciders {
  open: boolean;
  /** Whether those named decide it, or are only told (a sick report). */
  decision: boolean;
  step: 1 | 2 | null;
  who: string[];
  why: DeciderWhy;
  /** The manager is HR too: one step, recorded as decided as both. */
  asBoth?: true;
  /** Nobody else exists: the person's own absence is recorded, not approved. */
  recordable?: true;
}

function reader(facts: DeciderFacts) {
  const people = [...facts.people.values()];
  const hasReports = (id: string): boolean => people.some((one) => one.managerId === id);
  const isHere = (id: string): boolean => {
    const one = facts.people.get(id);
    return one !== undefined && one.active && !facts.isAway(id, facts.todayOf(id));
  };
  const hr = (out: ReadonlySet<string>): string[] => people.filter((one) => one.isHr && one.active && !out.has(one.id)).map((one) => one.id).sort();
  /** The first person here, climbing from `start`. */
  const nextUp = (start: string | null, out: ReadonlySet<string>): string | null => {
    const seen = new Set<string>();
    let at = start;
    for (let steps = 0; at !== null && steps < DECIDER_MAX_STEPS; steps += 1) {
      if (seen.has(at)) return null;
      seen.add(at);
      const one = facts.people.get(at);
      if (one === undefined) return null;
      if (!out.has(at) && isHere(at)) return at;
      at = one.managerId;
    }
    return null;
  };
  /** A cover who qualifies today, judged again at every decision. A cover of a cover is never followed. */
  const coverFor = (covered: string, out: ReadonlySet<string>): string | null => {
    const day = facts.todayOf(covered);
    const rows = facts.covers.filter((row) => row.forId === covered && row.from <= day && day <= row.to).sort((a, b) => (a.from === b.from ? (a.coverId < b.coverId ? -1 : 1) : a.from < b.from ? -1 : 1));
    for (const row of rows) {
      const cover = facts.people.get(row.coverId);
      if (cover === undefined || out.has(cover.id) || cover.id === covered || cover.managerId === covered) continue;
      if ((cover.isHr || hasReports(cover.id)) && isHere(cover.id)) return cover.id;
    }
    return null;
  };
  const eligible = (out: ReadonlySet<string>): string[] => people.filter((one) => one.active && !out.has(one.id) && (one.isHr || hasReports(one.id))).map((one) => one.id).sort();
  return { hasReports, isHere, hr, nextUp, coverFor, eligible, people };
}

/** How many of the manager's working days have passed since the wait began, up to the number that matters. */
function waited(facts: DeciderFacts, managerId: string, from: CivilDay, enough: number): number {
  const today = facts.todayOf(managerId);
  let count = 0;
  for (let day = addDays(from, 1); day <= today && count < enough; day = addDays(day, 1)) if (facts.isWorking(managerId, day)) count += 1;
  return count;
}

function ladder(request: DeciderRequest, facts: DeciderFacts, out: ReadonlySet<string>): Pick<Deciders, 'who' | 'why' | 'asBoth' | 'recordable'> {
  const read = reader(facts);
  const person = facts.people.get(request.personId)!;
  const enough = facts.waitDays ?? DEFAULT_WAIT_DAYS;
  /** Nobody the ladder reached: anyone who may decide, or, with nobody else at all, the person's own record. */
  const lastResort = (): Pick<Deciders, 'who' | 'why' | 'recordable'> => {
    const others = new Set([request.personId]);
    if (person.managerId === null && read.eligible(others).length === 0) return { who: [], why: 'sole', recordable: true };
    if (request.discreet) return { who: [], why: 'nobody' };
    const who = read.eligible(out);
    return who.length > 0 ? { who, why: 'eligible' } : { who: [], why: 'nobody' };
  };
  const hrOr = (why: DeciderWhy): Pick<Deciders, 'who' | 'why' | 'recordable'> => {
    const who = read.hr(out);
    return who.length > 0 ? { who, why } : lastResort();
  };

  const managerId = person.managerId;
  if (managerId === null) return hrOr('top');
  const manager = facts.people.get(managerId);
  if (manager !== undefined && !out.has(managerId) && read.isHere(managerId)) {
    const both = request.twoSteps === true && manager.isHr ? { asBoth: true as const } : {};
    if (waited(facts, managerId, request.waitFrom, enough) >= enough) {
      // A discreet type goes past the direct manager to HR alone.
      const also = request.discreet ? read.hr(out) : ((up) => (up === null ? read.hr(out) : [up]))(read.nextUp(manager.managerId, out));
      return { who: [...new Set([managerId, ...also])], why: 'waited', ...both };
    }
    return { who: [managerId], why: 'manager', ...both };
  }
  if (request.discreet) {
    const who = read.hr(out);
    if (who.length > 0) return { who, why: 'discreet-hr' };
    // No HR: the direct manager still decides it from wherever they are.
    if (manager?.active === true && !out.has(managerId)) return { who: [managerId], why: 'discreet-manager' };
    return lastResort();
  }
  const cover = read.coverFor(managerId, out);
  if (cover !== null) return { who: [cover], why: 'cover' };
  const up = read.nextUp(manager?.managerId ?? null, out);
  if (up !== null) return { who: [up], why: 'manager-away' };
  return hrOr('manager-away-hr');
}

/** Who decides this request now. */
export function decidersOf(request: DeciderRequest, facts: DeciderFacts): Deciders {
  const closed: Deciders = { open: false, decision: false, step: null, who: [], why: 'closed' };
  const person = facts.people.get(request.personId);
  if (person === undefined) return closed;
  const read = reader(facts);
  if (request.status === 'reported') {
    // A sick report tells the direct manager if they are here, otherwise HR. Never a cover.
    const manager = person.managerId;
    const who = manager !== null && manager !== person.id && read.isHere(manager) ? [manager] : read.hr(new Set([person.id]));
    return { open: true, decision: false, step: null, who, why: 'reported' };
  }
  if (request.status !== 'pending' && !(request.status === 'approved' && request.hasProposal === true)) return closed;
  if (request.status === 'pending' && request.step === 2) {
    const out = new Set([person.id, ...(request.firstSignerId === null || request.firstSignerId === undefined ? [] : [request.firstSignerId])]);
    const who = read.hr(out);
    if (who.length > 0) return { open: true, decision: true, step: 2, who, why: 'hr-step' };
    // The other HR has left since step 1: the ladder runs again, without the first signer.
    return { open: true, decision: true, step: 2, ...ladder(request, facts, out) };
  }
  return { open: true, decision: true, step: 1, ...ladder(request, facts, new Set([person.id])) };
}

/**
 * What follows when step 1 of a two-step request is signed: a second signer,
 * or one step when nobody else can be. Worked out then, so a sole HR who
 * signed first can never strand the request. A cover who is HR signs step 1 only.
 */
export function afterFirstStep(request: DeciderRequest, signerId: string, as: 'manager' | 'cover' | 'hr', facts: DeciderFacts): { steps: 1; reason: 'as-both' | 'no-second-signer' } | { steps: 2; who: string[] } {
  const read = reader(facts);
  const out = new Set([request.personId, signerId]);
  const who = read.hr(out);
  const signer = facts.people.get(signerId);
  if (as === 'manager' && signer?.isHr === true) return { steps: 1, reason: 'as-both' };
  if (who.length > 0) return { steps: 2, who };
  if (as !== 'cover' && signer?.isHr === true) return { steps: 1, reason: 'as-both' };
  const up = read.nextUp(signer?.managerId ?? null, out);
  return up === null ? { steps: 1, reason: 'no-second-signer' } : { steps: 2, who: [up] };
}
