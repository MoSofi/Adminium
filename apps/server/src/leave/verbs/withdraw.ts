// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Taken back, with a reason, and never by the person themselves. An approval
 * by whoever signed it, until the leave starts, or by HR; a report or a
 * recorded absence by whoever would decide it now, or by HR. A sick report
 * withdrawn gives its slots back to the leave it displaced.
 */
import { dayOf } from '../../crud/states.js';
import { assertSeen, daysOfRequest, decidersNow, NO_PROPOSAL, notAllowed, releaseDays, replayTypes, required, restoreDisplaced, type VerbHandler } from './shared.js';

export const withdraw: VerbHandler = async (call) => {
  assertSeen(call);
  const who = decidersNow(call);
  const id = String(call.row['id']);
  const first = dayOf(call.before['first_day']);
  const signed = async (): Promise<boolean> => call.act.by !== null && first !== null && first > call.today && (await call.kept.approvers([id])).get(id)?.userId === call.act.by;
  const asDecider = call.before['status'] === 'approved' ? await signed() : call.byId !== null && who.includes(call.byId);
  if (call.byId === call.person.id || (!call.byHr && !asDecider)) throw notAllowed(call, who);
  const reason = required(call.act.note, 'reason');
  const days = await daysOfRequest(call);
  await releaseDays(call, days, 'withdrawn');
  // A change still waiting goes with it: a withdrawn request is in nobody's queue.
  await call.kept.updateRequest(call.step.target.table, id, NO_PROPOSAL);
  const moved = await restoreDisplaced(call, days);
  await replayTypes(call, [call.type.id, ...moved]);
  // Why a sickness was withdrawn is said in its own record, never on an event the person and the door can read.
  if (call.type.code === 'sick') await call.kept.saveSickRecord(id, call.person.id, { note: reason });
  return { event: 'withdrawn', asRole: asDecider ? 'decider' : 'hr', ...(call.type.code === 'sick' ? {} : { data: { reason } }), tell: 'withdrawn' };
};
