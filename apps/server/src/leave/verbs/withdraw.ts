// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Approval taken back, with a reason, by whoever may decide the request now or
 * by HR, and never by the person themselves. A sick report withdrawn gives its
 * slots back to the leave it displaced.
 */
import { assertSeen, daysOfRequest, decidersNow, NO_PROPOSAL, notAllowed, releaseDays, replayTypes, required, restoreDisplaced, type VerbHandler } from './shared.js';

export const withdraw: VerbHandler = async (call) => {
  assertSeen(call);
  const who = decidersNow(call);
  const asDecider = call.byId !== null && who.includes(call.byId);
  if (call.byId === call.person.id || (!call.byHr && !asDecider)) throw notAllowed(call, who);
  const reason = required(call.act.note, 'reason');
  const days = await daysOfRequest(call);
  await releaseDays(call, days, 'withdrawn');
  // A change still waiting goes with it: a withdrawn request is in nobody's queue.
  await call.kept.updateRequest(call.step.target.table, String(call.row['id']), NO_PROPOSAL);
  const moved = await restoreDisplaced(call, days);
  await replayTypes(call, [call.type.id, ...moved]);
  // Why a sickness was withdrawn is said in its own record, never on an event the person and the door can read.
  if (call.type.code === 'sick') await call.kept.saveSickRecord(String(call.row['id']), call.person.id, { note: reason });
  return { event: 'withdrawn', asRole: asDecider ? 'decider' : 'hr', ...(call.type.code === 'sick' ? {} : { data: { reason } }), tell: 'withdrawn' };
};
