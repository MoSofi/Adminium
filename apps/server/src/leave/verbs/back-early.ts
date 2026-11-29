// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Back early: the person says when their leave really ended, whoever decides
 * it confirms, and the days after that are theirs again. Until then nothing
 * moves. Asked for leave that has not started, it is a change of dates instead.
 */
import { dayOf } from '../../crud/states.js';
import { ValidationFailedError } from '../../errors.js';
import { assertSeen, daysOfRequest, decidersNow, movedRefusal, NO_PROPOSAL, notAllowed, releaseDays, replayTypes, required, type VerbHandler } from './shared.js';

export const backEarlyAsk: VerbHandler = async (call) => {
  assertSeen(call);
  if (call.byId !== call.person.id) throw notAllowed(call);
  if (call.before['status'] !== 'approved' || dayOf(call.before['proposal_first_day']) !== null) throw movedRefusal();
  const last = dayOf(call.act.data?.['last_day']);
  const [first, end] = [dayOf(call.before['first_day']), dayOf(call.before['last_day'])];
  if (last === null || first === null || end === null || last < first || last >= end) throw new ValidationFailedError('Choose a day inside this leave, before its last.', { fields: { last_day: { code: 'outside' } } });
  if (first > call.today) throw new ValidationFailedError('This leave has not started: change its dates instead.', { fields: { last_day: { code: 'not-started' } } });
  await call.kept.updateRequest(call.step.target.table, String(call.row['id']), { proposal_first_day: first, proposal_last_day: last, proposal_first_part: call.before['first_part'] ?? 'full', proposal_last_part: 'full' });
  return { event: 'back-early-asked', asRole: 'person', data: { last_day: last }, tell: 'change-asked' };
};

export const backEarlyConfirm: VerbHandler = async (call) => {
  assertSeen(call);
  const last = dayOf(call.act.data?.['last_day']);
  const [first, proposedFirst, proposedLast] = [dayOf(call.before['first_day']), dayOf(call.before['proposal_first_day']), dayOf(call.before['proposal_last_day'])];
  if (call.before['status'] !== 'approved' || proposedLast === null || proposedFirst !== first || last !== proposedLast) throw movedRefusal();
  const who = decidersNow(call, true);
  const asDecider = call.byId !== null && who.includes(call.byId);
  if (call.byId === call.person.id || (!call.byHr && !asDecider)) throw notAllowed(call, who);
  const note = asDecider ? (call.act.note ?? null) : required(call.act.note, 'note');
  const days = await daysOfRequest(call);
  await releaseDays(call, days.filter((row) => row.day > last), 'returned');
  const units = days.filter((row) => row.day <= last).reduce((sum, row) => sum + row.units, 0);
  await call.kept.updateRequest(call.step.target.table, String(call.row['id']), { last_day: last, last_part: 'full', units, units_frozen: units, ...NO_PROPOSAL });
  await replayTypes(call, [call.type.id]);
  return { event: 'back-early-confirmed', asRole: asDecider ? 'decider' : 'hr', data: { note, last_day: last, units }, tell: 'returned' };
};
