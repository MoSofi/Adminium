// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A COMPANY CLOSURE. The days a location's calendar marks as the company's
 * own days off come out of each person's annual leave: one approved day row
 * per half day they would have worked, on a slot nothing else holds. Somebody
 * with too few days left can take the rest from next year, which is lent to
 * this one and told to them; or HR leaves them out by not applying their line.
 * Never recorded as unpaid. Undo hands the days and the loan back.
 */
import { leaveCore as core } from '@adminium/manifest';

import { AppError, ValidationFailedError } from '../../errors.js';
import { applyReplay, openYears, postEntry, postLot } from '../apply.js';
import { countFactsOf, virtualYear, type LeaveSetup, type LeaveTypeFacts } from '../facts.js';
import { tellPeople } from '../notices.js';
import { replayDays, replayLots } from '../replay-input.js';
import type { DayRow, EntryRow, LotRow } from '../rows.js';
import { applyContextOf } from './context.js';
import type { PlannedLine, RunKind, RunPerson, RunRequest, StoredLine } from './types.js';

interface ClosureFigures {
  year: number;
  /** The half days booked, each with what it counts. */
  days: { day: string; part: 'am' | 'pm'; units: number; name: string }[];
  units: number;
  /** What they are short of: lent from next year when the line is applied. */
  shortBy: number;
  nextYear: number | null;
}

interface Applied {
  days: string[];
  lot: string | null;
  entries: string[];
}

const yearOf = (request: RunRequest): number => {
  if (request.year === undefined) throw new ValidationFailedError('Say which year.', { fields: { year: { code: 'required' } } });
  return request.year;
};

const annualOf = (setup: LeaveSetup): LeaveTypeFacts | undefined => [...setup.types.values()].find((type) => type.code === 'annual' && type.isBalance);
const termVersionOf = (setup: LeaveSetup, personId: string): string => (setup.terms.get(personId) ?? []).map((term) => `${term.from}/${term.to ?? ''}/${term.patternId}/${String(term.share)}`).join(',');

/** The closure's half days this person would have worked and that nothing else holds. */
function closureDays(ctx: RunPerson, year: number, stored: readonly DayRow[]): ClosureFigures['days'] {
  const facts = countFactsOf(ctx.setup, ctx.person.id);
  const closed = Object.entries(facts.holidays).filter(([day, one]) => one.kind === 'company' && core.yearOf(day) === year).sort(([a], [b]) => (a < b ? -1 : 1));
  if (closed.length === 0) return [];
  // An unconfirmed calendar says nothing, so nothing is booked from it.
  if (!facts.confirmedYears.has(year)) throw new AppError(422, 'LEAVE_CALENDAR_UNCONFIRMED', `The ${String(year)} calendar for this location has not been confirmed yet.`, { year });
  // A closed day counts as the working day it would have been, as a request's count would: never a public holiday, nor a day off in their pattern.
  const working = { ...facts, holidays: Object.fromEntries(Object.entries(facts.holidays).filter(([, one]) => one.kind !== 'company')) };
  const held = new Set(stored.filter((row) => row.live).map((row) => `${row.day}\u0000${row.part}`));
  const { started, leftOn } = ctx.person;
  const out: ClosureFigures['days'] = [];
  for (const [day, one] of closed) {
    if ((started !== null && day < started) || (leftOn !== null && day > leftOn)) continue;
    for (const part of ['am', 'pm'] as const) {
      const units = core.partUnits(working, day, part);
      if (units > 0 && !held.has(`${day}\u0000${part}`)) out.push({ day, part, units, name: one.name });
    }
  }
  return out;
}

/** What the person would be short of with these days, as a save would judge them. */
function shortOf(ctx: RunPerson, type: LeaveTypeFacts, lots: readonly LotRow[], entries: readonly EntryRow[], stored: readonly DayRow[], days: ClosureFigures['days']): number {
  const state = core.leaveState({ lots: replayLots(lots, entries), days: replayDays(stored.filter((row) => row.typeId === type.id)), today: ctx.today, openYear: virtualYear(ctx.setup, ctx.person.id, type), draft: { days: days.map(({ day, part, units }) => ({ day, part, units })) } });
  return state.shortBy;
}

/** Where a loan from a year comes off: its open grants, in the order its days would use them. */
function lendFrom(lots: readonly LotRow[], entries: readonly EntryRow[], year: number, units: number): { lotId: string; units: number }[] {
  const moved = (id: string): number => entries.filter((entry) => entry.lotId === id).reduce((sum, entry) => sum + entry.outUnits, 0);
  const grants = lots.filter((lot) => lot.sourceYear === year && lot.state === 'open' && lot.postKey.startsWith('grant:')).sort((a, b) => (a.from === b.from ? core.compareIds(a.id, b.id) : a.from < b.from ? -1 : 1));
  let need = units;
  const out: { lotId: string; units: number }[] = [];
  for (const lot of grants) {
    if (need <= 0) break;
    const take = Math.min(need, Math.max(0, lot.amount - moved(lot.id)));
    if (take <= 0) continue;
    out.push({ lotId: lot.id, units: take });
    need -= take;
  }
  if (need > 0) throw new AppError(409, 'LEAVE_CLOSURE_TOO_FEW', `${String(year)} has too few days to lend for the closure. Leave this person out.`, { year, missing: need });
  return out;
}

export const closureRun: RunKind = {
  check(request) {
    yearOf(request);
  },
  people(request, setup) {
    // Somebody who left before the year began has no days in it.
    const start = core.yearStart(yearOf(request));
    return [...setup.people.values()].filter((one) => one.leftOn === null || one.leftOn >= start).map((one) => one.id);
  },
  async plan(ctx) {
    const year = yearOf(ctx.request);
    const type = annualOf(ctx.setup);
    if (type === undefined) return [];
    const stored = await ctx.kept.days(ctx.person.id);
    const days = closureDays(ctx, year, stored);
    if (days.length === 0) return [];
    const lots = await ctx.kept.lots(ctx.person.id, type.id);
    const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
    const shortBy = shortOf(ctx, type, lots, entries, stored, days);
    // What next year would lend must be there; worked out on its lots as they would open.
    if (shortBy > 0) {
      const next = year + 1;
      const nextLots = lots.some((lot) => lot.sourceYear === next && lot.postKey.startsWith('grant:')) ? lots : [...lots, ...virtualYear(ctx.setup, ctx.person.id, type)(next).map((lot): LotRow => ({ id: lot.id, typeId: type.id, balanceId: null, tier: lot.tier ?? null, sourceYear: next, from: lot.from, date: lot.date, state: 'open', amount: lot.amount, earn: null, postKey: `grant:${lot.id}` }))];
      lendFrom(nextLots, entries, next, shortBy);
    }
    const figures: ClosureFigures = { year, days, units: days.reduce((sum, one) => sum + one.units, 0), shortBy, nextYear: shortBy > 0 ? year + 1 : null };
    return [
      {
        personId: ctx.person.id,
        typeId: type.id,
        hash: { kind: 'closure', person: ctx.person.id, type: type.id, year, policyVersion: null, termVersion: termVersionOf(ctx.setup, ctx.person.id), noticeId: null, carry: 0, lapse: 0, held: 0, sources: [], extra: [JSON.stringify(days.map((one) => [one.day, one.part, one.units])), shortBy] },
        figures: { ...figures },
      } satisfies PlannedLine,
    ];
  },
  async post(ctx, planned, lineId) {
    const figures = planned.figures as unknown as ClosureFigures;
    const apply = applyContextOf(ctx, planned.typeId!);
    const applied: Applied = { days: [], lot: null, entries: [] };
    await openYears(apply, [figures.year]);
    const live = ctx.kept.table('leaveDays').columns.get('live')?.logicalType === 'boolean' ? true : 1;
    for (const one of figures.days) {
      const made = await ctx.kept.insert('leaveDays', { request_id: null, employee_id: ctx.person.id, person_user_id: ctx.person.userId, leave_type_id: planned.typeId, day: one.day, part: one.part, units: one.units, live, state: 'approved', returned_at: null, kind: 'closure' });
      applied.days.push(String(made['id']));
    }
    const touched: string[] = [];
    if (figures.shortBy > 0 && figures.nextYear !== null) {
      // Lent from next year: taken off its grants, and given to this one as a lot of its own.
      await openYears(apply, [figures.nextYear]);
      const lots = await ctx.kept.lots(ctx.person.id, planned.typeId!);
      const why = `Lent from ${String(figures.nextYear)} for the company closure`;
      for (const one of lendFrom(lots, await ctx.kept.entries(lots.map((lot) => lot.id)), figures.nextYear, figures.shortBy)) {
        const key = `advance-out:${String(figures.nextYear)}:closure-${lineId}:${one.lotId}`;
        await postEntry(apply, { lotId: one.lotId, kind: 'advance', inUnits: 0, outUnits: one.units, reason: why, postKey: key, runLineId: lineId });
        applied.entries.push(key);
        touched.push(one.lotId);
      }
      applied.lot = await postLot(apply, { postKey: `advance:${String(figures.year)}:closure-${lineId}`, tier: null, year: figures.year, from: core.yearStart(figures.year), date: core.yearEnd(figures.year), amount: figures.shortBy, reason: why, runLineId: lineId });
      touched.push(applied.lot);
    }
    await applyReplay(apply, { mode: 'absorb', touched });
    await ctx.kept.update('runLines', lineId, { figures: { ...planned.figures, request: { ...(ctx.request.scope === undefined ? {} : { scope: ctx.request.scope }), ...(ctx.request.input === undefined ? {} : { input: ctx.request.input }) }, applied } });
    return tellPeople(ctx.db, { target: ctx.target, kept: ctx.kept, setup: ctx.setup, at: ctx.at }, ctx.deps, { kind: 'adjusted', requestId: null, step: null, key: `closure-${lineId}` }, [{ personId: ctx.person.id, reason: 'yours' }]);
  },
  async undo(ctx, stored) {
    return undoClosure(ctx, stored);
  },
};

/** The closure's days and the loan taken back. Refused if the person would be left short. */
async function undoClosure(ctx: RunPerson, stored: StoredLine): Promise<(() => void)[]> {
  const applied = stored.figures['applied'] as Applied | undefined;
  if (applied === undefined) throw new AppError(409, 'LEAVE_RUN_NOT_APPLIED', 'This line is not applied.');
  const typeId = stored.typeId!;
  const made = new Set(applied.days);
  const lots = await ctx.kept.lots(ctx.person.id, typeId);
  const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
  const rows = await ctx.kept.days(ctx.person.id);
  const lent = lots.find((lot) => lot.id === applied.lot);
  const keys = new Set([...applied.entries, ...(lent === undefined ? [] : [`in:${lent.postKey}`])]);
  const mine = (list: readonly DayRow[]) => replayDays(list.filter((row) => row.typeId === typeId));
  const shortNow = core.replayLeave({ mode: 'judge', lots: replayLots(lots, entries), days: mine(rows) }).shortBy;
  const back = rows.map((row) => (made.has(row.id) ? { ...row, live: false, state: 'released' } : row));
  const shortLater = core.replayLeave({ mode: 'judge', lots: replayLots(lots.filter((lot) => lot.id !== applied.lot), entries.filter((entry) => !keys.has(entry.postKey))), days: mine(back) }).shortBy;
  if (shortLater > shortNow) {
    const spent = (shortLater - shortNow) / core.UNITS_PER_DAY;
    throw new AppError(409, 'LEAVE_RUN_SPENT', `${String(spent)} of these days ${spent === 1 ? 'is' : 'are'} already taken. Post a correction instead.`, { shortBy: shortLater - shortNow });
  }
  for (const id of made) await ctx.kept.update('leaveDays', id, { live: null, state: 'released' });
  if (lent !== undefined) await ctx.kept.remove('charges', (await ctx.kept.charges(rows.map((row) => row.id))).filter((charge) => charge.lotId === lent.id).map((charge) => charge.id));
  const ids: string[] = [];
  const touched = new Set<string>();
  for (const key of keys) {
    const row = await ctx.kept.byPostKey('entries', key);
    if (row !== null) {
      ids.push(String(row['id']));
      touched.add(String(row['lot_id']));
    }
  }
  await ctx.kept.remove('entries', ids);
  if (lent !== undefined) await ctx.kept.remove('lots', [lent.id]);
  touched.delete(applied.lot ?? '');
  await applyReplay(applyContextOf(ctx, typeId), { mode: 'absorb', touched: [...touched] });
  return [];
}
