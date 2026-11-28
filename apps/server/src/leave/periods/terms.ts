// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A CHANGE OF TERMS. A year's lots were opened from the terms of the day they
 * opened; when a person's terms for that year change later (a new share, a
 * backdated start), the run works out what the year gives now and posts the
 * difference. In a year still open the difference is that year's: more days
 * come as a lot from the date the change takes effect, fewer come off the
 * year's own lots as an entry that leaves them as handed-back days do. A
 * closed year never reopens: the difference is posted in the current year
 * instead. No lot's amount is ever changed, so each year's own figures stay its
 * own. Days taken away need a reason, and the person is told.
 */
import { leaveCore as core } from '@adminium/manifest';

import { AppError, ValidationFailedError } from '../../errors.js';
import { applyReplay, openYears, postEntry, postLot, syncHolidayRows } from '../apply.js';
import { lotsToOpen, policyOn, type LeaveSetup } from '../facts.js';
import { tellPeople } from '../notices.js';
import { replayDays, replayLots } from '../replay-input.js';
import type { EntryRow, LotRow } from '../rows.js';
import { applyContextOf } from './context.js';
import type { PlannedLine, RunKind, RunPerson, RunRequest, StoredLine } from './types.js';

export interface TierChange {
  tier: string | null;
  /** What the year gives now, and what has been posted for it. */
  now: number;
  was: number;
  delta: number;
}

interface TermsFigures {
  year: number;
  /** Whether that year has been closed: then the difference lands in `into`. */
  closed: boolean;
  into: number;
  /** The day more days can be taken from. */
  from: string;
  until: string;
  tiers: TierChange[];
  reason: string | null;
  /** What the person would be short by, with the days they have booked. */
  shortBy: number;
}

interface Applied {
  made: string[];
  entries: string[];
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
export const tierKey = (tier: string | null): string => tier ?? 'none';
const ofYear = (lot: LotRow, year: number): boolean => lot.sourceYear === year && (lot.postKey.startsWith('grant:') || lot.postKey.startsWith(`terms:${String(year)}:`));
const termVersionOf = (setup: LeaveSetup, personId: string): string => (setup.terms.get(personId) ?? []).map((term) => `${term.from}/${term.to ?? ''}/${term.patternId}/${String(term.share)}`).join(',');

/**
 * What a year gives now against what has been posted for it, tier by tier:
 * its own grants and every change of terms made for it, from whichever year's
 * lot a decrease came off. Only the tiers that differ.
 */
export function tierChanges(wanted: readonly { tier: string | null; amount: number }[], lots: readonly LotRow[], entries: readonly EntryRow[], year: number): TierChange[] {
  const byId = new Map(lots.map((lot) => [lot.id, lot]));
  const tiers = new Map<string, TierChange>();
  const tierOf = (tier: string | null): TierChange => {
    const key = tierKey(tier);
    let held = tiers.get(key);
    if (held === undefined) {
      held = { tier, now: 0, was: 0, delta: 0 };
      tiers.set(key, held);
    }
    return held;
  };
  for (const lot of wanted) tierOf(lot.tier).now += lot.amount;
  for (const lot of lots) {
    if (ofYear(lot, year)) tierOf(lot.tier).was += lot.amount;
    // What a closed year was given or lost later sits in another year, under this year's name.
    else if (lot.postKey.startsWith(`terms:${String(year)}:`)) tierOf(lot.tier).was += lot.amount;
  }
  // What a change of terms took away for this year, from whichever year's lot it came off.
  for (const entry of entries) {
    const lot = byId.get(entry.lotId);
    if (lot !== undefined && entry.postKey.startsWith(`terms-out:${String(year)}:`)) tierOf(lot.tier).was -= entry.outUnits;
  }
  return [...tiers.values()].map((one) => ({ ...one, delta: one.now - one.was })).filter((one) => one.delta !== 0);
}

/** Where days handed to a closed year's person go: this year, or next if this one leaves too little time to take them. */
function untilFor(ctx: RunPerson, today: string): string {
  const end = core.yearEnd(core.yearOf(today));
  return core.daysBetween(today, end) >= (policyOn(ctx.setup, ctx.person.id, today)?.minNoticeDays ?? 90) ? end : core.yearEnd(core.yearOf(today) + 1);
}

async function termsFor(ctx: RunPerson, year: number): Promise<{ typeId: string; figures: TermsFigures; sources: { id: string; left: number }[] }[]> {
  const out: { typeId: string; figures: TermsFigures; sources: { id: string; left: number }[] }[] = [];
  for (const type of ctx.setup.types.values()) {
    if (!type.isBalance) continue;
    const wanted = lotsToOpen(ctx.setup, ctx.person.id, type, year);
    const lots = await ctx.kept.lots(ctx.person.id, type.id);
    // A year nobody has opened will open with the terms as they are.
    if (wanted.length === 0 || !lots.some((lot) => lot.sourceYear === year && lot.postKey.startsWith('grant:'))) continue;
    const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
    const changes = tierChanges(wanted, lots, entries, year);
    if (changes.length === 0) continue;
    const closed = lots.some((lot) => lot.sourceYear === year && lot.postKey.startsWith('grant:') && lot.state !== 'open');
    const into = closed ? core.yearOf(ctx.today) : year;
    const starts = (ctx.setup.terms.get(ctx.person.id) ?? []).map((term) => term.from).filter((from) => from >= core.yearStart(year) && from <= core.yearEnd(year)).sort();
    const from = closed ? ctx.today : (starts.at(-1) ?? core.yearStart(year));
    const until = closed ? untilFor(ctx, ctx.today) : core.yearEnd(year);
    const reason = reasonOf(ctx.request);
    if (changes.some((one) => one.delta < 0) && reason === null) throw new AppError(422, 'LEAVE_REASON_NEEDED', 'This takes days away. Say why, and the person is told.');
    // What it would leave them short of, as the save would see it: a shortfall nobody can refuse goes on the overdraft lot.
    const shortBy = shortAfter(lots, entries, (await ctx.kept.days(ctx.person.id)).filter((row) => row.typeId === type.id), changes, into, from, until);
    out.push({ typeId: type.id, figures: { year, closed, into, from, until, tiers: changes, reason, shortBy }, sources: lots.filter((lot) => ofYear(lot, year) || lot.sourceYear === into).map((lot) => ({ id: lot.id, left: lot.amount })) });
  }
  return out;
}

/** The lots a decrease takes from, newest first, with what each can still give: its own year's grants and its own changes of terms. */
function takenFrom(lots: readonly LotRow[], entries: readonly EntryRow[], year: number, tier: string | null): { lot: LotRow; room: number }[] {
  const moved = (id: string): number => entries.filter((entry) => entry.lotId === id).reduce((sum, entry) => sum + entry.outUnits, 0);
  return lots
    .filter((lot) => lot.sourceYear === year && lot.state === 'open' && (lot.postKey.startsWith('grant:') || lot.postKey.startsWith(`terms:${String(year)}:`)) && tierKey(lot.tier) === tierKey(tier))
    .sort((a, b) => (a.from === b.from ? core.compareIds(b.id, a.id) : a.from < b.from ? 1 : -1))
    .map((lot) => ({ lot, room: Math.max(0, lot.amount - moved(lot.id)) }));
}

/** Where a decrease lands, lot by lot. Throws when the year has too little to take it from. */
export function takes(lots: readonly LotRow[], entries: readonly EntryRow[], year: number, tier: string | null, units: number): { lotId: string; units: number }[] {
  let need = units;
  const out: { lotId: string; units: number }[] = [];
  for (const { lot, room } of takenFrom(lots, entries, year, tier)) {
    if (need <= 0) break;
    const take = Math.min(need, room);
    if (take <= 0) continue;
    out.push({ lotId: lot.id, units: take });
    need -= take;
  }
  if (need > 0) throw new AppError(409, 'LEAVE_TERMS_TOO_LITTLE', `${String(year)} has too few days left on its lots to take this from.`, { year, missing: need });
  return out;
}

function shortAfter(lots: readonly LotRow[], entries: readonly EntryRow[], days: Parameters<typeof replayDays>[0], changes: readonly TierChange[], into: number, from: string, until: string): number {
  const next = [...lots];
  const out = [...entries];
  for (const change of changes) {
    if (change.delta > 0) {
      next.push({ id: `terms:${tierKey(change.tier)}`, typeId: '', balanceId: null, tier: change.tier, sourceYear: into, from, date: until, state: 'open', amount: change.delta, earn: null, postKey: `terms:${String(into)}:` });
      continue;
    }
    // A year not opened yet is opened before the decrease lands: until then it shows nothing to take.
    if (!lots.some((lot) => lot.sourceYear === into && lot.postKey.startsWith('grant:'))) continue;
    for (const one of takes(lots, out, into, change.tier, -change.delta)) out.push({ lotId: one.lotId, kind: 'terms', inUnits: 0, outUnits: one.units, postKey: 'terms-out:preview' });
  }
  const before = core.replayLeave({ mode: 'judge', lots: replayLots(lots, entries), days: replayDays(days) }).shortBy;
  return Math.max(0, core.replayLeave({ mode: 'judge', lots: replayLots(next, out), days: replayDays(days) }).shortBy - before);
}

export const termsRun: RunKind = {
  check(request) {
    yearOf(request);
    reasonOf(request);
  },
  async plan(ctx) {
    const year = yearOf(ctx.request);
    return (await termsFor(ctx, year)).map(({ typeId, figures, sources }): PlannedLine => ({
      personId: ctx.person.id,
      typeId,
      hash: { kind: 'terms', person: ctx.person.id, type: typeId, year, policyVersion: null, termVersion: termVersionOf(ctx.setup, ctx.person.id), noticeId: null, carry: 0, lapse: 0, held: 0, sources, extra: [JSON.stringify(figures.tiers), figures.closed ? 'closed' : 'open', figures.into, figures.from, figures.until] },
      figures: { ...figures },
    }));
  },
  async post(ctx, planned, lineId) {
    const figures = planned.figures as unknown as TermsFigures;
    const apply = applyContextOf(ctx, planned.typeId!);
    const applied: Applied = { made: [], entries: [] };
    const touched = new Set<string>();
    const why = figures.reason ?? `Terms changed for ${String(figures.year)}`;
    // A closed year's difference lands in this year, which is opened first so that it counts as itself.
    if (figures.closed) await openYears(apply, [figures.into]);
    for (const change of figures.tiers) {
      if (change.delta > 0) {
        applied.made.push(await postLot(apply, { postKey: `terms:${String(figures.year)}:${lineId}:${tierKey(change.tier)}`, tier: change.tier, year: figures.into, from: figures.from, date: figures.until, amount: change.delta, reason: why, runLineId: lineId }));
        continue;
      }
      const lots = await ctx.kept.lots(ctx.person.id, planned.typeId!);
      for (const one of takes(lots, await ctx.kept.entries(lots.map((lot) => lot.id)), figures.into, change.tier, -change.delta)) {
        const key = `terms-out:${String(figures.year)}:${lineId}:${one.lotId}`;
        await postEntry(apply, { lotId: one.lotId, kind: 'terms', inUnits: 0, outUnits: one.units, reason: why, postKey: key, runLineId: lineId });
        applied.entries.push(key);
        touched.add(one.lotId);
      }
    }
    // A share under full time takes the public holidays on its days from the allowance (England): the rows follow the new terms, in a year still open.
    if (!figures.closed) await syncHolidayRows(apply, figures.year, ctx.person.leftOn);
    await applyReplay(apply, { mode: 'absorb', touched: [...applied.made, ...touched] });
    await ctx.kept.update('runLines', lineId, { figures: { ...planned.figures, request: { ...(ctx.request.scope === undefined ? {} : { scope: ctx.request.scope }), ...(ctx.request.input === undefined ? {} : { input: ctx.request.input }) }, applied } });
    return tellPeople(ctx.db, { target: ctx.target, kept: ctx.kept, setup: ctx.setup, at: ctx.at }, ctx.deps, { kind: 'adjusted', requestId: null, step: null, key: `terms-${lineId}` }, [{ personId: ctx.person.id, reason: 'yours' }]);
  },
  async undo(ctx, stored) {
    return undoTerms(ctx, stored);
  },
};

/** The lots as they were before this line, refused with the figure if the person would be left short. */
async function undoTerms(ctx: RunPerson, stored: StoredLine): Promise<(() => void)[]> {
  const applied = stored.figures['applied'] as Applied | undefined;
  if (applied === undefined) throw new AppError(409, 'LEAVE_RUN_NOT_APPLIED', 'This line is not applied.');
  const typeId = stored.typeId!;
  const lots = await ctx.kept.lots(ctx.person.id, typeId);
  const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
  const made = new Set(applied.made);
  const ours = (key: string): boolean => applied.entries.includes(key) || applied.made.some((id) => key === `in:${lots.find((lot) => lot.id === id)?.postKey ?? ''}`);
  const back = lots.filter((lot) => !made.has(lot.id));
  const days = replayDays((await ctx.kept.days(ctx.person.id)).filter((row) => row.typeId === typeId));
  const shortNow = core.replayLeave({ mode: 'judge', lots: replayLots(lots, entries), days }).shortBy;
  const shortLater = core.replayLeave({ mode: 'judge', lots: replayLots(back, entries.filter((entry) => !ours(entry.postKey))), days }).shortBy;
  if (shortLater > shortNow) {
    const spent = (shortLater - shortNow) / core.UNITS_PER_DAY;
    throw new AppError(409, 'LEAVE_RUN_SPENT', `${String(spent)} of these days ${spent === 1 ? 'is' : 'are'} already taken. Post a correction instead.`, { shortBy: shortLater - shortNow });
  }
  const dayIds = (await ctx.kept.days(ctx.person.id)).map((row) => row.id);
  await ctx.kept.remove('charges', (await ctx.kept.charges(dayIds)).filter((charge) => made.has(charge.lotId)).map((charge) => charge.id));
  const keys = [...applied.entries, ...lots.filter((lot) => made.has(lot.id)).map((lot) => `in:${lot.postKey}`)];
  const ids: string[] = [];
  for (const key of keys) {
    const row = await ctx.kept.byPostKey('entries', key);
    if (row !== null) ids.push(String(row['id']));
  }
  await ctx.kept.remove('entries', ids);
  await ctx.kept.remove('lots', [...made]);
  const from = new Set(applied.entries.map((key) => key.slice(key.lastIndexOf(':') + 1)));
  await applyReplay(applyContextOf(ctx, typeId), { mode: 'absorb', touched: [...from] });
  return [];
}
