// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE RECOUNT. A booked day was counted when it was asked for, and frozen when
 * it was approved. When the calendar or a person's pattern changes later, the
 * recount shows each person's days as they were counted and as they count now,
 * and applying it writes the difference: a day no longer worked hands its
 * units back, a public holiday row is made or taken away, and the request's
 * total follows. A day newly worked inside booked leave is listed for HR and
 * never booked for the person. In a closed year the days handed back come back
 * as restored days in the current year, so the closed year's figures stand.
 */
import { leaveCore as core } from '@adminium/manifest';

import { AppError, ValidationFailedError } from '../../errors.js';
import { applyReplay } from '../apply.js';
import { countFactsOf, presetFor, type LeaveSetup } from '../facts.js';
import { tellPeople } from '../notices.js';
import { replayDays, replayLots } from '../replay-input.js';
import type { DayRow } from '../rows.js';
import { stampAfter } from '../stamp.js';
import { applyContextOf } from './context.js';
import type { PlannedLine, RunKind, RunPerson, RunRequest, StoredLine } from './types.js';

/** A booked half day whose count has moved. `to` 0 hands it back. */
interface DayChange {
  dayId: string;
  requestId: string | null;
  day: string;
  part: 'am' | 'pm';
  from: number;
  to: number;
}

/** What a recount line does, as it is kept on the line. */
interface RecountFigures {
  year: number;
  reason: string | null;
  changes: DayChange[];
  /** Public holiday rows to make, take away, or count again. */
  holidays: { add: { day: string; part: 'am' | 'pm'; units: number }[]; remove: string[]; units: { dayId: string; from: number; to: number }[] };
  /** Days now worked inside booked leave: HR's to look at; nobody's days are booked by a recount. */
  unbooked: string[];
  before: number;
  after: number;
}

/** What applying wrote, so that undo can put it back. */
interface Applied {
  made: string[];
  days: { id: string; units: number; live: boolean; state: string; returnedAt: string | null }[];
  requests: { id: string; units: number | null; frozen: number | null }[];
}

const yearOf = (request: RunRequest): number => {
  if (request.year === undefined) throw new ValidationFailedError('Say which year.', { fields: { year: { code: 'required' } } });
  return request.year;
};

const reasonOf = (request: RunRequest): string | null => {
  const raw = request.input?.['reason'];
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string' || raw.trim().length > 200) throw new ValidationFailedError('Say why in a few words.', { fields: { reason: { code: 'invalid' } } });
  return raw.trim() === '' ? null : raw.trim();
};

/** The day's slot. */
const slot = (day: string, part: string): string => `${day}\u0000${part}`;

/** The half days of a request's span that are worked now and that it does not hold. */
function unbookedOf(facts: core.CountFacts, rows: readonly DayRow[], year: number): string[] {
  const byRequest = new Map<string, DayRow[]>();
  for (const row of rows) if (row.requestId !== null) byRequest.set(row.requestId, [...(byRequest.get(row.requestId) ?? []), row]);
  const out = new Set<string>();
  for (const held of byRequest.values()) {
    const days = held.map((row) => row.day).sort();
    const [first, last] = [days[0]!, days.at(-1)!];
    const booked = new Set(held.map((row) => row.day));
    for (const day of core.daysFrom(first, last)) {
      if (core.yearOf(day) !== year || booked.has(day)) continue;
      if (core.partUnits(facts, day, 'am') > 0 || core.partUnits(facts, day, 'pm') > 0) out.add(day);
    }
  }
  return [...out].sort();
}

async function recountFor(ctx: RunPerson, year: number): Promise<{ typeId: string; figures: RecountFigures }[]> {
  const facts = countFactsOf(ctx.setup, ctx.person.id);
  // An unconfirmed calendar says nothing, so nothing is recounted against it.
  if (!facts.confirmedYears.has(year)) return [];
  const stored = await ctx.kept.days(ctx.person.id);
  const reason = reasonOf(ctx.request);
  const out: { typeId: string; figures: RecountFigures }[] = [];
  for (const type of ctx.setup.types.values()) {
    // Sickness is recorded as it happened, and never counted against an allowance.
    if (type.code === 'sick') continue;
    const mine = stored.filter((row) => row.typeId === type.id && core.yearOf(row.day) === year);
    const booked = mine.filter((row) => row.live && row.kind === 'leave' && (row.state === 'approved' || row.state === 'pending'));
    const changes = booked.flatMap((row): DayChange[] => {
      const to = core.partUnits(facts, row.day, row.part);
      return to === row.units ? [] : [{ dayId: row.id, requestId: row.requestId, day: row.day, part: row.part, from: row.units, to }];
    });
    const holidays: RecountFigures['holidays'] = { add: [], remove: [], units: [] };
    const preset = presetFor(ctx.setup, ctx.person.id);
    // A year nobody has opened holds no holiday rows: the save that opens it writes them from the calendar as it is then.
    const opened = (await ctx.kept.lots(ctx.person.id, type.id)).some((lot) => (lot.sourceYear || core.yearOf(lot.from)) === year && lot.postKey.startsWith('grant:'));
    if (type.code === 'annual' && preset !== null && opened) {
      const shares = ctx.setup.terms.get(ctx.person.id) ?? [];
      const wanted = core.holidaysWithin(facts, year, (term) => preset.holidaysWithin(shares.find((one) => one.from === term.from)?.share ?? 1000), ctx.person.leftOn) ?? [];
      const standing = mine.filter((row) => row.kind === 'holiday' && row.live);
      const want = new Map(wanted.map((one) => [slot(one.day, one.part), one]));
      for (const row of standing) {
        const next = want.get(slot(row.day, row.part));
        if (next === undefined) holidays.remove.push(row.id);
        else if (next.units !== row.units) holidays.units.push({ dayId: row.id, from: row.units, to: next.units });
      }
      const have = new Set(standing.map((row) => slot(row.day, row.part)));
      const dropping = new Set(changes.filter((one) => one.to === 0).map((one) => one.dayId));
      for (const one of wanted) {
        if (have.has(slot(one.day, one.part))) continue;
        // A sick day keeps its slot: a holiday never lands on one.
        const held = stored.find((row) => row.live && row.kind !== 'holiday' && row.day === one.day && row.part === one.part && !dropping.has(row.id));
        if (held !== undefined) continue;
        holidays.add.push({ day: one.day, part: one.part, units: one.units });
      }
    }
    const unbooked = unbookedOf(facts, booked, year);
    if (changes.length === 0 && holidays.add.length + holidays.remove.length + holidays.units.length === 0 && unbooked.length === 0) continue;
    const before = changes.reduce((sum, one) => sum + one.from, 0);
    const after = changes.reduce((sum, one) => sum + one.to, 0);
    out.push({ typeId: type.id, figures: { year, reason, changes, holidays, unbooked, before, after } });
  }
  return out;
}

const termVersionOf = (setup: LeaveSetup, personId: string): string => (setup.terms.get(personId) ?? []).map((term) => `${term.from}/${term.to ?? ''}/${term.patternId}/${String(term.share)}`).join(',');

/** Whether a line writes anything: one that only lists days for HR is shown and never posted. */
const writes = (figures: RecountFigures): boolean => figures.changes.length + figures.holidays.add.length + figures.holidays.remove.length + figures.holidays.units.length > 0;

export const recountRun: RunKind = {
  check(request) {
    yearOf(request);
    reasonOf(request);
  },
  async plan(ctx) {
    const year = yearOf(ctx.request);
    return (await recountFor(ctx, year)).map(({ typeId, figures }): PlannedLine => ({
      personId: ctx.person.id,
      typeId,
      hash: {
        kind: 'recount',
        person: ctx.person.id,
        type: typeId,
        year,
        policyVersion: null,
        termVersion: termVersionOf(ctx.setup, ctx.person.id),
        noticeId: null,
        carry: 0,
        lapse: 0,
        held: 0,
        sources: [],
        extra: [JSON.stringify([figures.changes.map((one) => [one.dayId, one.to]), figures.holidays, figures.unbooked])],
      },
      figures: { ...figures },
      empty: !writes(figures),
    }));
  },
  async post(ctx, planned, lineId) {
    const figures = planned.figures as unknown as RecountFigures;
    const apply = applyContextOf(ctx, planned.typeId!);
    const stored = new Map((await ctx.kept.days(ctx.person.id)).map((row) => [row.id, row]));
    const applied: Applied = { made: [], days: [], requests: [] };
    const keep = (id: string): void => {
      const row = stored.get(id);
      if (row !== undefined && !applied.days.some((one) => one.id === id)) applied.days.push({ id, units: row.units, live: row.live, state: row.state, returnedAt: row.returnedAt === null ? null : String(row.returnedAt) });
    };
    // A day handed back goes first, in its own statement: Postgres checks the key per statement.
    for (const change of figures.changes) {
      keep(change.dayId);
      await ctx.kept.update('leaveDays', change.dayId, change.to === 0 ? { live: null, state: 'released', returned_at: ctx.at } : { units: change.to });
    }
    for (const id of figures.holidays.remove) {
      keep(id);
      await ctx.kept.update('leaveDays', id, { live: null, state: 'released' });
    }
    for (const one of figures.holidays.units) {
      keep(one.dayId);
      await ctx.kept.update('leaveDays', one.dayId, { units: one.to });
    }
    const live = ctx.kept.table('leaveDays').columns.get('live')?.logicalType === 'boolean' ? true : 1;
    for (const one of figures.holidays.add) {
      const made = await ctx.kept.insert('leaveDays', { request_id: null, employee_id: ctx.person.id, person_user_id: ctx.person.userId, leave_type_id: planned.typeId, day: one.day, part: one.part, units: one.units, live, state: 'approved', returned_at: null, kind: 'holiday' });
      applied.made.push(String(made['id']));
    }
    // Each request's total follows its days, with an event saying why.
    const requests = [...new Set(figures.changes.map((one) => one.requestId).filter((id): id is string => id !== null))];
    const table = ctx.target.table;
    const rows = await ctx.kept.requestRows(table, requests);
    const days = await ctx.kept.days(ctx.person.id);
    for (const row of rows) {
      const id = String(row['id']);
      const units = days.filter((day) => day.requestId === id && day.live).reduce((sum, day) => sum + day.units, 0);
      const frozen = row['units_frozen'] === null || row['units_frozen'] === undefined ? null : Number(row['units_frozen']);
      applied.requests.push({ id, units: row['units'] === null || row['units'] === undefined ? null : Number(row['units']), frozen });
      await ctx.kept.updateRequest(table, id, { units, ...(frozen === null ? {} : { units_frozen: units }), updated_at: stampAfter(row['updated_at'], Date.parse(ctx.at)) });
      await ctx.kept.insert('events', { request_id: id, person_user_id: ctx.person.userId, kind: 'recounted', by_user_id: ctx.by, as_role: 'hr', from_state: row['status'] ?? null, to_state: row['status'] ?? null, data: { from: Number(row['units'] ?? 0), to: units, reason: figures.reason, line: lineId }, at: ctx.at });
    }
    await applyReplay(apply, { mode: 'absorb' });
    await ctx.kept.update('runLines', lineId, { figures: { ...planned.figures, request: { ...(ctx.request.scope === undefined ? {} : { scope: ctx.request.scope }), ...(ctx.request.input === undefined ? {} : { input: ctx.request.input }) }, applied } });
    return tellPeople(ctx.db, { target: ctx.target, kept: ctx.kept, setup: ctx.setup, at: ctx.at }, ctx.deps, { kind: 'adjusted', requestId: null, step: null, key: `recount-${lineId}` }, [{ personId: ctx.person.id, reason: 'yours' }]);
  },
  async undo(ctx, stored) {
    return undoDays(ctx, stored);
  },
};

/** A recount taken back: the days and totals as they were, refused if a slot has been taken since or the person would be left short. */
async function undoDays(ctx: RunPerson, stored: StoredLine): Promise<(() => void)[]> {
  const applied = stored.figures['applied'] as Applied | undefined;
  if (applied === undefined) throw new AppError(409, 'LEAVE_RUN_NOT_APPLIED', 'This line is not applied.');
  const typeId = stored.typeId!;
  const rows = await ctx.kept.days(ctx.person.id);
  const made = new Set(applied.made);
  const restoring = new Set(applied.days.filter((one) => one.live).map((one) => one.id));
  // A slot one of these days held, taken since by another day: that day stands.
  for (const was of applied.days.filter((one) => one.live)) {
    const row = rows.find((one) => one.id === was.id);
    if (row === undefined) throw new AppError(409, 'LEAVE_RUN_MOVED_SINCE', 'Days recorded since have moved these days. Post a correction instead.');
    const taken = rows.some((other) => other.live && other.id !== was.id && !made.has(other.id) && !restoring.has(other.id) && other.day === row.day && other.part === row.part);
    if (taken) throw new AppError(409, 'LEAVE_RUN_MOVED_SINCE', 'Days recorded since have moved these days. Post a correction instead.');
  }
  // In memory first: given back, the days must still fit.
  const back = rows.map((row) => {
    if (made.has(row.id)) return { ...row, live: false, state: 'released' };
    const was = applied.days.find((one) => one.id === row.id);
    return was === undefined ? row : { ...row, units: was.units, live: was.live, state: was.state };
  });
  const lots = await ctx.kept.lots(ctx.person.id, typeId);
  const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
  const mine = (list: readonly DayRow[]) => replayDays(list.filter((row) => row.typeId === typeId));
  const shortNow = core.replayLeave({ mode: 'judge', lots: replayLots(lots, entries), days: mine(rows) }).shortBy;
  const shortAfter = core.replayLeave({ mode: 'judge', lots: replayLots(lots, entries), days: mine(back) }).shortBy;
  if (ctx.setup.types.get(typeId)?.isBalance === true && shortAfter > shortNow) {
    const spent = (shortAfter - shortNow) / core.UNITS_PER_DAY;
    throw new AppError(409, 'LEAVE_RUN_SPENT', `${String(spent)} of these days ${spent === 1 ? 'is' : 'are'} already taken. Post a correction instead.`, { shortBy: shortAfter - shortNow });
  }
  for (const id of made) await ctx.kept.update('leaveDays', id, { live: null, state: 'released' });
  const live = ctx.kept.table('leaveDays').columns.get('live')?.logicalType === 'boolean' ? true : 1;
  // What goes back to holding nothing first, then what holds a slot again.
  for (const was of [...applied.days].sort((a, b) => Number(a.live) - Number(b.live))) await ctx.kept.update('leaveDays', was.id, { units: was.units, live: was.live ? live : null, state: was.state, returned_at: was.returnedAt });
  const stamps = new Map((await ctx.kept.requestRows(ctx.target.table, applied.requests.map((one) => one.id))).map((row) => [String(row['id']), row['updated_at']]));
  for (const one of applied.requests) {
    await ctx.kept.updateRequest(ctx.target.table, one.id, { units: one.units, ...(one.frozen === null ? {} : { units_frozen: one.frozen }), updated_at: stampAfter(stamps.get(one.id), Date.parse(ctx.at)) });
    await ctx.kept.insert('events', { request_id: one.id, person_user_id: ctx.person.userId, kind: 'recount-undone', by_user_id: ctx.by, as_role: 'hr', from_state: null, to_state: null, data: { to: one.units, line: stored.id }, at: ctx.at });
  }
  await applyReplay(applyContextOf(ctx, typeId), { mode: 'absorb' });
  return [];
}

