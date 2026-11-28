// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Who is told of a change to a request. Everyone told gets one kept notice,
 * unique by a key built from what it is, and a notice never holds a leave type.
 * A sick or parental matter never reaches a cover or a next person up, because
 * `decidersOf` never names one for it.
 */
import { decidersOf, type DeciderFacts, type DeciderRequest } from './deciders.js';

export type LeaveNoticeKind = 'asked' | 'step' | 'change-asked' | 'decided' | 'cancelled' | 'withdrawn' | 'sick-reported' | 'sick-ended' | 'recorded' | 'returned' | 'adjusted' | LeaveDailyNoticeKind | LeaveWeeklyNoticeKind;

/**
 * What the daily job tells, as time passes: a request has waited long enough
 * for the next person up to decide it too (`waited`), a sick report's last day
 * has gone by (`still-off`, to the person), a cover's days have begun
 * (`covering`, to the cover), and a leaver's last day has come (`days-owed`).
 */
export type LeaveDailyNoticeKind = 'waited' | 'still-off' | 'covering' | 'days-owed';

/**
 * What the weekly job tells: a manager, who of their direct reports is away
 * next week (`weekly`). It names people and days, each "Away", never a type.
 */
export type LeaveWeeklyNoticeKind = 'weekly';

/** Why this person is the one told. */
export type ToldReason = 'yours' | 'manager' | 'cover' | 'next-up' | 'hr';

export interface Told {
  personId: string;
  reason: ToldReason;
}

/** The events the person themselves is told of; every other tells whoever decides it now. `adjusted` is HR's recount or change of terms moving their days. */
const TELLS_THE_PERSON: ReadonlySet<LeaveNoticeKind> = new Set(['decided', 'withdrawn', 'recorded', 'returned', 'adjusted', 'still-off', 'days-owed']);

/** Who is told of this event on this request, each once. */
export function whoIsTold(kind: LeaveNoticeKind, request: DeciderRequest, facts: DeciderFacts): Told[] {
  if (TELLS_THE_PERSON.has(kind)) return [{ personId: request.personId, reason: 'yours' }];
  // A report's end is told as the report was: to the manager if they are here, otherwise HR.
  const asked: DeciderRequest = kind === 'sick-reported' || kind === 'sick-ended' ? { ...request, status: 'reported' } : kind === 'cancelled' ? { ...request, status: 'pending' } : request;
  const out = decidersOf(asked, facts);
  const managerId = facts.people.get(request.personId)?.managerId ?? null;
  return out.who.map((personId) => {
    if (personId === managerId) return { personId, reason: 'manager' };
    if (out.why === 'cover') return { personId, reason: 'cover' };
    return { personId, reason: facts.people.get(personId)?.isHr === true ? 'hr' : 'next-up' };
  });
}

/** One notice row per person told: `<kind>:<request or ->:<step or ->:<person>:<reason>`. */
export function noticePostKey(input: { kind: string; requestId?: string | number | null | undefined; step?: number | null | undefined; personId: string | number; reason: string }): string {
  const part = (value: string | number | null | undefined): string => (value === null || value === undefined ? '-' : String(value));
  return `${input.kind}:${part(input.requestId)}:${part(input.step)}:${String(input.personId)}:${input.reason}`;
}
