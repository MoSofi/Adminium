// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An open sick report runs to today and is extended a day at a time, so nobody
 * says in advance when somebody will be well. Ending it gives later slots back
 * to the leave it displaced. Days it displaced before that stay displaced, and
 * charged, until HR confirms them.
 */
import { leaveCore as core } from '@adminium/manifest';

import { dayOf } from '../../crud/states.js';
import { AppError, ValidationFailedError } from '../../errors.js';
import { countFactsOf, isWorking, presetFor } from '../facts.js';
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
  // Whoever was told of the report hears it ended, but not of their own move; a report nobody was told of is told as one would be now.
  const reported = await call.kept.noticesOf(String(call.row['id']), 'sick-reported');
  const told = reported.length === 0 ? undefined : reported.filter((one) => one.personId !== call.byId).map((one) => ({ personId: one.personId, reason: one.reason as core.ToldReason }));
  return { event: 'sick-ended', asRole, data: { day }, tell: 'sick-ended', ...(told === undefined ? {} : { told }), saysTold: true };
};

/**
 * HR hands displaced days back: the person's leave for those days returns.
 * Until then they stay charged. On a German policy it takes a certificate.
 */
export const sickConfirmReturn: VerbHandler = async (call) => {
  if (!call.byHr || call.byId === call.person.id) throw notAllowed(call);
  if (call.type.code !== 'sick') throw movedRefusal();
  const id = String(call.row['id']);
  const certificate = call.act.data?.['certificate'] === true;
  const onFile = dayOf((await call.kept.sickRecord(id))?.['certificate_on']) !== null;
  if (presetFor(call.setup, call.person.id)?.key === 'germany' && !certificate && !onFile) throw new AppError(422, 'LEAVE_CERTIFICATE', 'This policy needs a medical certificate before the days can return.');
  const ids = new Set(((call.act.data?.['day_ids'] ?? []) as readonly unknown[]).map(String));
  const [first, last] = [dayOf(call.before['first_day']), dayOf(call.before['last_day'])];
  const stored = await call.kept.days(call.person.id);
  const rows = stored.filter((row) => ids.has(row.id));
  const valid = (row: (typeof rows)[number]) => row.state === 'displaced' && row.returnedAt === null && first !== null && last !== null && row.day >= first && row.day <= last;
  if (ids.size === 0 || rows.length !== ids.size || !rows.every(valid)) throw new ValidationFailedError('Choose days this report displaced and nobody has handed back.', { fields: { day_ids: { code: 'not-displaced' } } });
  for (const row of rows) await call.kept.update('leaveDays', row.id, { returned_at: call.at });
  await replayTypes(call, rows.map((row) => row.typeId));
  // The certificate and what follows it are HR's record, and appear on nothing the person or the door can read.
  const followUp = dayOf(call.act.data?.['follow_up_on']);
  const note = call.act.data?.['note'];
  await call.kept.saveSickRecord(id, call.person.id, { ...(certificate ? { certificate_on: call.today } : {}), ...(followUp === null ? {} : { follow_up_on: followUp }), ...(typeof note === 'string' ? { note } : {}) });
  return { event: 'return-confirmed', asRole: 'hr', data: { days: rows.length }, tell: 'returned' };
};
