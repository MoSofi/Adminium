// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A change of approved leave. Asking stores the new dates on the request and
 * holds nothing: no slot and no balance. The original stands until somebody
 * decides, and then the same transaction lets the old days go, writes the new
 * ones and judges them; if they no longer fit, the original still stands.
 * Leave that has not started can be given up the same way: asked, then
 * decided, and only then cancelled.
 */
import { leaveCore as core } from '@adminium/manifest';

import { dayOf } from '../../crud/states.js';
import { AppError, ValidationFailedError } from '../../errors.js';
import { openYears } from '../apply.js';
import { countFactsOf } from '../facts.js';
import { assertSeen, daysOfRequest, decidersNow, movedRefusal, nextStamp, NO_PROPOSAL, notAllowed, optional, releaseDays, replayTypes, required, writeDays, type VerbCall, type VerbDone, type VerbHandler } from './shared.js';

const partOf = (value: unknown): core.PartChoice => (value === 'am' || value === 'pm' ? value : 'full');

/** Asking to give up approved leave that has not started: kept as a first day with no last, and nothing moves until it is decided. */
async function cancelAsk(call: VerbCall, reason: string | null): Promise<VerbDone> {
  const first = dayOf(call.before['first_day']);
  if (first === null || first <= call.today) throw new ValidationFailedError('This leave has started: say when you came back instead.', { fields: { cancel: { code: 'started' } } });
  await call.kept.updateRequest(call.step.target.table, String(call.row['id']), { ...NO_PROPOSAL, proposal_first_day: first });
  return { event: 'cancel-asked', asRole: 'person', data: reason === null ? {} : { reason }, tell: 'change-asked' };
}

export const changeAsk: VerbHandler = async (call) => {
  assertSeen(call);
  if (call.byId !== call.person.id) throw notAllowed(call);
  if (call.before['status'] !== 'approved' || dayOf(call.before['proposal_first_day']) !== null) throw movedRefusal();
  const reason = optional(call.act.note);
  if (call.act.data?.['cancel'] === true) return cancelAsk(call, reason);
  const [first, last] = [dayOf(call.row['proposal_first_day']), dayOf(call.row['proposal_last_day'])];
  if (first === null || !core.isCivilDay(first)) throw new ValidationFailedError('Choose the first day.', { fields: { first_day: { code: 'required' } } });
  if (last === null || !core.isCivilDay(last)) throw new ValidationFailedError('Choose the last day.', { fields: { last_day: { code: 'required' } } });
  if (last < first) throw new ValidationFailedError('The last day is before the first.', { fields: { last_day: { code: 'before-first' } } });
  const [firstPart, lastPart] = [partOf(call.row['proposal_first_part']), partOf(call.row['proposal_last_part'])];
  if (first === dayOf(call.before['first_day']) && last === dayOf(call.before['last_day']) && firstPart === partOf(call.before['first_part']) && lastPart === partOf(call.before['last_part'])) {
    throw new ValidationFailedError('Those are the dates you already have.', { fields: { first_day: { code: 'unchanged' } } });
  }
  const count = core.countDays(countFactsOf(call.setup, call.person.id), first, last, firstPart, lastPart);
  if (count.unconfirmed !== undefined) throw new AppError(422, 'LEAVE_CALENDAR_UNCONFIRMED', `The ${String(count.unconfirmed)} calendar for this location has not been confirmed yet.`, { year: count.unconfirmed });
  if (count.days.length === 0) throw new AppError(422, 'LEAVE_NOTHING_TO_BOOK', "There's nothing to book on those days.", { skipped: count.skipped });
  return { event: 'change-asked', asRole: 'person', data: { first_day: first, last_day: last, units: count.units, ...(reason === null ? {} : { reason }) }, tell: 'change-asked' };
};

/** Giving the request up, decided: approved, it is cancelled and its days return; declined, the leave stands. */
async function cancelDecide(call: VerbCall, asRole: string, note: string | null): Promise<VerbDone> {
  const id = String(call.row['id']);
  const table = call.step.target.table;
  if (call.act.data?.['to'] === 'declined') {
    await call.kept.updateRequest(table, id, NO_PROPOSAL);
    return { event: 'cancel-declined', asRole, data: { note }, tell: 'decided' };
  }
  await releaseDays(call, await daysOfRequest(call), 'cancelled');
  await replayTypes(call, [call.type.id]);
  await call.kept.updateRequest(table, id, { status: 'cancelled', step: null, ...NO_PROPOSAL, updated_at: nextStamp(call) });
  return { event: 'cancel-approved', asRole, data: { note }, tell: 'decided', moved: { status: 'cancelled', step: null } };
}

export const changeDecide: VerbHandler = async (call) => {
  assertSeen(call);
  const [first, last] = [dayOf(call.before['proposal_first_day']), dayOf(call.before['proposal_last_day'])];
  if (call.before['status'] !== 'approved' || first === null) throw movedRefusal();
  const who = decidersNow(call, true);
  const asDecider = call.byId !== null && who.includes(call.byId);
  if (call.byId === call.person.id || (!call.byHr && !asDecider)) throw notAllowed(call, who);
  // HR stepping in says why.
  const note = asDecider ? (call.act.note ?? null) : required(call.act.note, 'note');
  const asRole = asDecider ? 'decider' : 'hr';
  if (last === null) return cancelDecide(call, asRole, note);
  const id = String(call.row['id']);
  const table = call.step.target.table;
  if (call.act.data?.['to'] === 'declined') {
    await call.kept.updateRequest(table, id, NO_PROPOSAL);
    return { event: 'change-declined', asRole, data: { note }, tell: 'decided' };
  }
  const [firstPart, lastPart] = [partOf(call.before['proposal_first_part']), partOf(call.before['proposal_last_part'])];
  const judged = await call.judge({ employee_id: call.person.id, leave_type_id: call.type.id, first_day: first, last_day: last, first_part: firstPart, last_part: lastPart }, { replaces: id, asStatus: 'approved' });
  // Refused here, the whole write goes back: the original stands.
  if ('refusal' in judged) throw judged.refusal;
  await releaseDays(call, await daysOfRequest(call), 'released');
  await openYears(call.apply, [...new Set(judged.count.days.map((one) => core.yearOf(one.day)))].sort((a, b) => a - b));
  const fresh = await writeDays(call, judged.count, 'approved');
  await replayTypes(call, [call.type.id], 'judge', fresh);
  await call.kept.updateRequest(table, id, { first_day: first, last_day: last, first_part: firstPart, last_part: lastPart, units: judged.count.units, units_frozen: judged.count.units, ...NO_PROPOSAL });
  return { event: 'change-approved', asRole, data: { note, first_day: first, last_day: last, units: judged.count.units }, tell: 'decided' };
};
