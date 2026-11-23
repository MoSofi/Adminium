// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A request decided. Who may is worked out here, under the person's lock, from
 * what is true now. The route sends no state: a first step of two leaves the
 * request waiting, so the state is this verb's to set.
 *
 * Every approval counts the days again. If the calendar moved them, the rows
 * follow; a day sickness took stays displaced and keeps charging.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../../crud/mask.js';
import { dayOf, instantOf } from '../../crud/states.js';
import { NotFoundError } from '../../errors.js';
import { openYears } from '../apply.js';
import { deciderRequestOf } from '../door-facts.js';
import { countFactsOf } from '../facts.js';
import { assertSeen, canSee, decidersNow, daysOfRequest, movedRefusal, notAllowed, releaseDays, replayTypes, required, writeDays, type VerbCall, type VerbHandler } from './shared.js';

const partOf = (value: unknown): core.PartChoice => (value === 'am' || value === 'pm' ? value : 'full');

/** A stamp later than the one seen, so whoever read the row before this move is held to it even within one second. */
function nextStamp(call: VerbCall): string {
  const was = instantOf(call.before['updated_at']);
  const now = Date.parse(call.at);
  return new Date(was !== null && was >= now ? was + 1000 : now).toISOString();
}

/** The request's rows brought to what was counted now. Answers the rows new to it. */
async function followCount(call: VerbCall, count: core.DayCount, state: 'pending' | 'approved'): Promise<Set<string>> {
  const slot = (day: string, part: string): string => `${day}\u0000${part}`;
  const held = await daysOfRequest(call);
  const counted = new Map(count.days.flatMap((one) => one.parts.map((part) => [slot(one.day, part.part), part.units] as const)));
  await releaseDays(call, held.filter((row) => !counted.has(slot(row.day, row.part))), 'released');
  const have = new Map(held.map((row) => [slot(row.day, row.part), row]));
  for (const row of held) {
    const units = counted.get(slot(row.day, row.part));
    if (units === undefined) continue;
    const moved = units !== row.units;
    const settles = row.live && row.state === 'pending' && state === 'approved';
    if (moved || settles) await call.kept.update('leaveDays', row.id, { ...(moved ? { units } : {}), ...(settles ? { state } : {}) });
  }
  const added = count.days.map((one) => ({ ...one, parts: one.parts.filter((part) => !have.has(slot(one.day, part.part))) })).filter((one) => one.parts.length > 0);
  if (added.length === 0) return new Set();
  await openYears(call.apply, [...new Set(added.map((one) => core.yearOf(one.day)))].sort((a, b) => a - b));
  return writeDays(call, { ...count, days: added }, state);
}

/**
 * What follows a first signature, worked out now so nobody is left waiting on a
 * second signer who does not exist. Null: this request takes one step anyway.
 */
function stepsAfter(call: VerbCall, request: core.DeciderRequest, facts: core.DeciderFacts, values: Row, as: string): ReturnType<typeof core.afterFirstStep> | null {
  const threshold = call.policy?.thresholdDays;
  if (threshold === null || threshold === undefined) return null;
  // On the days as they count now: a holiday added since can bring it under the line.
  const counted = core.countDays(countFactsOf(call.setup, call.person.id), String(values['first_day']), String(values['last_day']), partOf(values['first_part']), partOf(values['last_part']));
  if (counted.units <= threshold * core.UNITS_PER_DAY) return null;
  const twoSteps = { ...request, twoSteps: true };
  const after = core.afterFirstStep(twoSteps, call.byId ?? '', as === 'cover' ? 'cover' : as === 'manager' ? 'manager' : 'hr', facts);
  if (after.steps === 1) return after;
  // The second step has to reach somebody, by the same rule that will be asked when it is decided.
  const second = core.decidersOf({ ...twoSteps, step: 2, firstSignerId: call.byId }, facts);
  return second.who.length === 0 ? { steps: 1, reason: 'no-second-signer' } : after;
}

export const decide: VerbHandler = async (call) => {
  assertSeen(call);
  if (call.before['status'] !== 'pending') throw canSee(call, decidersNow(call)) ? movedRefusal() : new NotFoundError('Record not found.');
  const id = String(call.row['id']);
  const table = call.step.target.table;
  const signers = await call.kept.firstSigners([id]);
  const held = deciderRequestOf({ setup: call.setup, facts: call.facts }, call.before, signers);
  if (held === null) throw new NotFoundError('Record not found.');
  const answer = core.decidersOf(held.request, held.facts);
  if (call.byId === call.person.id) throw notAllowed(call, answer.who);
  // Whoever signed the first step does not sign the second, even as HR.
  if (held.request.step === 2 && call.act.by !== null && signers.get(id) === call.act.by) throw notAllowed(call, answer.who);
  const named = call.byId !== null && answer.who.includes(call.byId);
  if (!named && !call.byHr) throw notAllowed(call, answer.who);
  const as = !named ? 'hr' : call.byId === call.person.managerId ? 'manager' : answer.why === 'cover' ? 'cover' : call.byHr ? 'hr' : 'next-up';
  // HR stepping in says why.
  const note = named ? (call.act.note ?? null) : required(call.act.note, 'note');
  const stamp = nextStamp(call);
  if (call.act.data?.['to'] === 'declined') {
    await releaseDays(call, await daysOfRequest(call), 'declined');
    await replayTypes(call, [call.type.id]);
    await call.kept.updateRequest(table, id, { status: 'declined', step: null, updated_at: stamp });
    return { event: 'declined', asRole: as, data: { note }, tell: 'decided', moved: { status: 'declined', step: null } };
  }
  const values = { employee_id: call.person.id, leave_type_id: call.type.id, first_day: dayOf(call.before['first_day']), last_day: dayOf(call.before['last_day']), first_part: call.before['first_part'], last_part: call.before['last_part'] };
  const after = held.request.step === 2 ? null : stepsAfter(call, held.request, held.facts, values, as);
  const goesOn = after?.steps === 2;
  const judged = await call.judge(values, { replaces: id, asStatus: goesOn ? 'pending' : 'approved', keepsDisplaced: true });
  // Refused here, the whole write goes back and the request still waits.
  if ('refusal' in judged) throw judged.refusal;
  const fresh = await followCount(call, judged.count, goesOn ? 'pending' : 'approved');
  await replayTypes(call, [call.type.id], 'judge', fresh);
  if (goesOn) {
    await call.kept.updateRequest(table, id, { step: 2, units: judged.count.units, updated_at: stamp });
    return { event: 'step-approved', asRole: as, data: { note, units: judged.count.units }, tell: 'step', moved: { status: 'pending', step: 2, firstSignerId: call.byId } };
  }
  await call.kept.updateRequest(table, id, { status: 'approved', step: null, units: judged.count.units, units_frozen: judged.count.units, updated_at: stamp });
  return { event: 'approved', asRole: as, data: { note, units: judged.count.units, ...(after?.steps === 1 ? { oneStep: after.reason } : {}) }, tell: 'decided', moved: { status: 'approved', step: null } };
};
