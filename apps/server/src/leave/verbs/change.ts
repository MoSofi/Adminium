// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A change of approved leave. Asking stores the new dates on the request and
 * holds nothing: no slot and no balance. The original stands until somebody
 * decides, and then the same transaction lets the old days go, writes the new
 * ones and judges them; if they no longer fit, the original still stands.
 */
import { leaveCore as core } from '@adminium/manifest';

import { dayOf } from '../../crud/states.js';
import { AppError, ValidationFailedError } from '../../errors.js';
import { countFactsOf } from '../facts.js';
import { assertSeen, movedRefusal, notAllowed, type VerbHandler } from './shared.js';

const partOf = (value: unknown): core.PartChoice => (value === 'am' || value === 'pm' ? value : 'full');

export const changeAsk: VerbHandler = async (call) => {
  assertSeen(call);
  if (call.byId !== call.person.id) throw notAllowed(call);
  if (call.before['status'] !== 'approved' || dayOf(call.before['proposal_first_day']) !== null) throw movedRefusal();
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
  return { event: 'change-asked', asRole: 'person', data: { first_day: first, last_day: last, units: count.units }, tell: 'change-asked' };
};
