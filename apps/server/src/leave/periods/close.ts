// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE YEAR CLOSE. Each person's days of a year carry, lapse through the gate,
 * or are held. A closed year never reopens: what changes later is a correction
 * in the year it is noticed.
 */
import { leaveCore as core } from '@adminium/manifest';

import { AppError, ValidationFailedError } from '../../errors.js';
import { applyReplay, postEntry, postLot } from '../apply.js';
import { policyOn, presetFor, todayOf, type LeaveSetup } from '../facts.js';
import { replayDays, replayLots } from '../replay-input.js';
import { applyContextOf } from './context.js';
import { closeLotsOf } from './lots.js';
import { noticesFor } from './notice-facts.js';
import type { PlannedLine, RunKind, RunPerson, RunRequest } from './types.js';

const yearOf = (request: RunRequest): number => {
  if (request.year === undefined) throw new ValidationFailedError('Say which year.', { fields: { year: { code: 'required' } } });
  return request.year;
};

/** The reasons HR recorded for carrying somebody's days, by person. */
function reasonsOf(request: RunRequest, year: number): Map<string, { until: string }> {
  const raw = request.input?.['carry'];
  if (raw === undefined) return new Map();
  if (raw === null || typeof raw !== 'object') throw new ValidationFailedError('Those carry reasons cannot be read.', { fields: { carry: { code: 'invalid' } } });
  const out = new Map<string, { until: string }>();
  for (const [person, value] of Object.entries(raw as Record<string, unknown>)) {
    const until = (value as { until?: unknown } | null)?.until;
    if (!core.isCivilDay(until) || until <= core.yearEnd(year)) throw new ValidationFailedError('A carry runs to a day after the year ends.', { fields: { carry: { code: 'until' } } });
    out.set(person, { until });
  }
  return out;
}

const termVersionOf = (ctx: RunPerson): string => (ctx.setup.terms.get(ctx.person.id) ?? []).map((term) => `${term.from}/${term.to ?? ''}/${term.patternId}/${String(term.share)}`).join(',');

interface Closing {
  typeId: string;
  line: core.CloseLine;
  policyVersion: number | null;
  /** Why a notice that went is not proved, for HR's screen: never part of the hash. */
  noticeMissing: string | null;
  /** That notice's mail failed or its address is stopped: never part of the hash. */
  noticeBounced: boolean;
}

async function closeFor(ctx: RunPerson, year: number): Promise<Closing[]> {
  const out: Closing[] = [];
  const preset = presetFor(ctx.setup, ctx.person.id);
  const policy = policyOn(ctx.setup, ctx.person.id, core.yearEnd(year));
  const stored = await ctx.kept.days(ctx.person.id);
  const discreet = stored.filter((row) => row.live && row.state !== 'pending' && ctx.setup.types.get(row.typeId)?.discreet === true);
  for (const type of ctx.setup.types.values()) {
    if (!type.isBalance) continue;
    if ((await ctx.kept.lots(ctx.person.id, type.id)).length === 0) continue;
    const lots = await closeLotsOf(ctx, type, stored);
    const notice = await noticesFor(ctx, type.id, year, policy?.graceDays ?? preset?.graceDays ?? 0);
    const reason = reasonsOf(ctx.request, year).get(ctx.person.id) ?? null;
    const months = preset?.holdLimitMonths ?? null;
    const line = core.closeLine({
      year,
      today: ctx.today,
      lots,
      carry: preset?.carry ?? null,
      reason,
      notice,
      minNoticeDays: policy?.minNoticeDays ?? preset?.minNoticeDays ?? 0,
      awayBetween: (from, to) => discreet.some((row) => from <= row.day && row.day <= to),
      holdLimit: months === null ? null : core.holdLimitDay(year, months),
    });
    if (line.stage !== 'none') {
      const unproved = line.why === 'not-proved' ? notice(line.stage) : null;
      out.push({ typeId: type.id, line, policyVersion: policy?.version ?? null, noticeMissing: unproved?.missing ?? null, noticeBounced: unproved?.bounced === true });
    }
  }
  return out;
}

/** Every location has finished the year. */
const yearIsOver = (setup: LeaveSetup, year: number): boolean => [...setup.people.keys()].every((id) => todayOf(setup, id) > core.yearEnd(year));

export const closeRun: RunKind = {
  check(request) {
    reasonsOf(request, yearOf(request));
  },
  checkApply(request, setup) {
    const year = yearOf(request);
    if (!yearIsOver(setup, year)) throw new AppError(409, 'LEAVE_YEAR_NOT_OVER', `${String(year)} has not ended everywhere yet.`, { year });
  },
  people: (_request, setup) => [...setup.people.values()].filter((one) => one.leftOn === null).map((one) => one.id),
  async plan(ctx) {
    const year = yearOf(ctx.request);
    const lines = await closeFor(ctx, year);
    return lines.map(({ typeId, line, policyVersion, noticeMissing, noticeBounced }): PlannedLine => ({
      personId: ctx.person.id,
      typeId,
      hash: { kind: 'close', person: ctx.person.id, type: typeId, year, policyVersion, termVersion: termVersionOf(ctx), noticeId: line.noticeId, carry: line.carry, lapse: line.lapse, held: line.held, sources: line.sources.map((one) => ({ id: one.id, left: one.left })), extra: [line.stage, line.until] },
      figures: { ...line, noticeMissing, noticeBounced },
    }));
  },
  async post(ctx, planned, lineId) {
    const line = planned.figures as unknown as core.CloseLine;
    const apply = applyContextOf(ctx, planned.typeId!);
    const year = yearOf(ctx.request);
    const lots = new Map((await ctx.kept.lots(ctx.person.id, planned.typeId!)).map((lot) => [lot.id, lot]));
    for (const source of line.sources) {
      const lot = lots.get(source.id);
      if (lot === undefined) throw new Error('A lot of this line has gone.');
      if (source.carry > 0) {
        await postEntry(apply, { lotId: source.id, kind: 'carry-out', inUnits: 0, outUnits: source.carry, reason: `Carried over to ${String(line.until)}`, postKey: `carry-out:${lineId}:${source.id}`, runLineId: lineId });
        // It inherits where its source could be spent from, so a day of the old year recorded late can still take it.
        await postLot(apply, { postKey: `carry:${lineId}:${source.id}`, tier: lot.tier, year, balanceYear: year + 1, from: lot.from, date: line.until, amount: source.carry, reason: `Carried over from ${String(year)}`, runLineId: lineId });
      }
      if (source.lapse > 0) await postEntry(apply, { lotId: source.id, kind: 'lapse', inUnits: 0, outUnits: source.lapse, reason: 'Lapsed, after a notice', postKey: `lapse:${lineId}:${source.id}`, runLineId: lineId });
      await ctx.kept.update('lots', source.id, { state: source.held > 0 ? 'held' : 'sealed' });
    }
    const carried = (await ctx.kept.lots(ctx.person.id, planned.typeId!)).filter((lot) => lot.postKey.startsWith(`carry:${lineId}:`)).map((lot) => lot.id);
    await applyReplay(apply, { mode: 'absorb', touched: [...line.sources.map((one) => one.id), ...carried] });
    return [];
  },
  async undo(ctx, stored) {
    const line = stored.figures as unknown as core.CloseLine;
    const lineId = stored.id;
    const typeId = stored.typeId!;
    const apply = applyContextOf(ctx, typeId);
    const sourceIds = new Set(line.sources.map((one) => one.id));
    const lots = await ctx.kept.lots(ctx.person.id, typeId);
    const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
    const carried = lots.filter((lot) => lot.postKey.startsWith(`carry:${lineId}:`));
    const carriedIds = new Set(carried.map((lot) => lot.id));
    const ours = (entry: { postKey: string }): boolean => entry.postKey.startsWith(`carry-out:${lineId}:`) || entry.postKey.startsWith(`lapse:${lineId}:`) || entry.postKey.startsWith(`in:carry:${lineId}:`);
    // A day recorded since took back a lapse or handed days back on these lots: that history stands, and a correction says the rest.
    if (entries.some((entry) => sourceIds.has(entry.lotId) && (entry.kind === 'lapse-fix' || entry.kind === 'restore-out'))) throw new AppError(409, 'LEAVE_RUN_MOVED_SINCE', 'Days recorded since have moved these lots. Post a correction instead.');
    // What this line did, taken out in memory first: the person must not be left short by it.
    const before = (state: (lot: (typeof lots)[number]) => 'open' | 'held' | 'sealed') => lots.filter((lot) => !carriedIds.has(lot.id)).map((lot) => ({ ...lot, state: state(lot) }));
    const prior = line.stage === 'held' ? 'held' : 'open';
    const days = replayDays((await ctx.kept.days(ctx.person.id)).filter((row) => row.typeId === typeId));
    const shortNow = core.replayLeave({ mode: 'judge', lots: replayLots(lots, entries), days }).shortBy;
    const shortAfter = core.replayLeave({ mode: 'judge', lots: replayLots(before((lot) => (sourceIds.has(lot.id) ? prior : lot.state)), entries.filter((entry) => !ours(entry))), days }).shortBy;
    if (shortAfter > shortNow) {
      const taken = shortAfter - shortNow;
      const spent = taken / core.UNITS_PER_DAY;
      throw new AppError(409, 'LEAVE_RUN_SPENT', `${String(spent)} of these days ${spent === 1 ? 'is' : 'are'} already taken. Post a correction instead.`, { shortBy: taken });
    }
    // The charges on the carried lots go first, then what this line posted, then the lots it made.
    const dayIds = (await ctx.kept.days(ctx.person.id)).map((row) => row.id);
    await ctx.kept.remove('charges', (await ctx.kept.charges(dayIds)).filter((charge) => carriedIds.has(charge.lotId)).map((charge) => charge.id));
    const keys = [...line.sources.flatMap((one) => [`carry-out:${lineId}:${one.id}`, `lapse:${lineId}:${one.id}`, `in:carry:${lineId}:${one.id}`])];
    const entryIds: string[] = [];
    for (const key of keys) {
      const row = await ctx.kept.byPostKey('entries', key);
      if (row !== null) entryIds.push(String(row['id']));
    }
    await ctx.kept.remove('entries', entryIds);
    await ctx.kept.remove('lots', [...carriedIds]);
    for (const id of sourceIds) await ctx.kept.update('lots', id, { state: prior });
    await applyReplay(apply, { mode: 'absorb', touched: [...sourceIds] });
    return [];
  },
};
