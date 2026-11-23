// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An open sick report runs to today and is extended a day at a time, so nobody
 * says in advance when somebody will be well. Ending it gives later slots back
 * to the leave it displaced. Days it displaced before that stay displaced, and
 * charged, until HR confirms them.
 */
import { leaveCore as core } from '@adminium/manifest';

import { dayOf } from '../../crud/states.js';
import { ValidationFailedError } from '../../errors.js';
import { countFactsOf, isWorking } from '../facts.js';
import { assertSeen, daysOfRequest, movedRefusal, notAllowed, releaseDays, replayTypes, restoreDisplaced, takeSlots, writeDays, type VerbCall, type VerbHandler } from './shared.js';

/** The person, their manager or HR, and which of them this is. */
function reporter(call: VerbCall): 'person' | 'manager' | 'hr' {
  if (call.byId === call.person.id) return 'person';
  if (call.byId !== null && call.byId === call.person.managerId) return 'manager';
  if (call.byHr) return 'hr';
  throw notAllowed(call);
}

const refused = (message: string, code: string) => new ValidationFailedError(message, { fields: { day: { code } } });

export const sickExtend: VerbHandler = async (call) => {
  assertSeen(call);
  const asRole = reporter(call);
  if (call.before['status'] !== 'reported') throw movedRefusal();
  const day = dayOf(call.act.data?.['day']);
  const last = dayOf(call.before['last_day']);
  if (day === null || last === null || day <= last) throw refused('Choose a day after the last one reported.', 'not-after');
  if (day > call.today) throw refused('A sick day is reported once it has come.', 'ahead');
  for (let between = core.addDays(last, 1); between < day; between = core.addDays(between, 1)) {
    if (isWorking(call.setup, call.person.id, between)) throw refused('A sick report is extended a day at a time.', 'one-at-a-time');
  }
  const facts = countFactsOf(call.setup, call.person.id);
  const count = core.countDays({ ...facts, confirmedYears: new Set([...facts.confirmedYears, core.yearOf(last), core.yearOf(day)]) }, core.addDays(last, 1), day);
  const moved = await takeSlots(call, count);
  await writeDays(call, count, 'reported');
  await call.kept.updateRequest(call.step.target.table, String(call.row['id']), { last_day: day, last_part: 'full', units: Number(call.before['units'] ?? 0) + count.units });
  await replayTypes(call, moved);
  return { event: 'sick-extended', asRole, data: { day } };
};

export const sickEnd: VerbHandler = async (call) => {
  assertSeen(call);
  const asRole = reporter(call);
  if (call.before['status'] !== 'reported') throw movedRefusal();
  const day = dayOf(call.act.data?.['day']);
  const [first, last] = [dayOf(call.before['first_day']), dayOf(call.before['last_day'])];
  if (day === null || first === null || last === null || day < first || day > last) throw refused('Choose a day of this report.', 'outside');
  const days = await daysOfRequest(call);
  const after = days.filter((row) => row.day > day);
  // The sick rows go first: the leave they displaced takes the slot back.
  await releaseDays(call, after, 'ended');
  const moved = await restoreDisplaced(call, after);
  const units = days.filter((row) => row.day <= day).reduce((sum, row) => sum + row.units, 0);
  await call.kept.updateRequest(call.step.target.table, String(call.row['id']), { last_day: day, last_part: 'full', units, units_frozen: units });
  await replayTypes(call, moved);
  return { event: 'sick-ended', asRole, data: { day } };
};
