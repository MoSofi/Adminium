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
 *
 * Where a leave year starts later than January (France's June, Denmark's
 * September), a calendar year holds two: the end of last year's, expiring with
 * this one, and the start of this year's, expiring a year later. Each is open
 * or closed on its own, and a change to the later one lands on its own lots,
 * kept to the day they expire.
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
  /**
   * For the lot of a leave year that runs past this calendar year (France's
   * from June, Denmark's from September): the day that leave year's lots
   * expire. Left out, the change is to the leave year that ends with this one.
   */
  expires?: string | undefined;
}

/** Where a change lands: in its own year while that is open, in the current year once it is closed. */
export interface TermsPlace {
  /** Whether that leave year has been closed: then the difference lands in `into`. */
  closed: boolean;
  into: number;
  /** The day more days can be taken from. */
  from: string;
  until: string;
}

interface TermsFigures extends TermsPlace {
  year: number;
  tiers: TierChange[];
  /** The places of the changes to a leave year that runs past this one, by the day its lots expire. */
  later?: (TermsPlace & { expires: string })[] | undefined;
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
 * A calendar year holds the lots of one leave year, or, where the leave year
 * starts later than January (France, Denmark), of two: the end of the one
 * begun last year, which expires with this year, and the start of this year's,
 * which expires a year later. A lot of the second answers the day it expires;
 * one of the first, or of a calendar leave year, answers null.
 */
export const laterExpiry = (date: string | null, year: number): string | null => (date !== null && date > core.yearEnd(year) ? date : null);

/** The name a change of terms is posted under: the year, and for the later leave year in it, the day its lots expire. */
export const termsTag = (year: number, expires: string | null | undefined): string => (expires === null || expires === undefined ? String(year) : `${String(year)}@${expires}`);

/** The later leave year a change of terms was posted for, from its key: null for the calendar one, undefined for another year's. */
function taggedExpiry(key: string, prefix: 'terms' | 'terms-out', year: number): string | null | undefined {
  if (key.startsWith(`${prefix}:${String(year)}:`)) return null;
  const head = `${prefix}:${String(year)}@`;
  if (!key.startsWith(head)) return undefined;
  const rest = key.slice(head.length);
  return rest.slice(0, rest.indexOf(':'));
}

/**
 * What a year gives now against what has been posted for it, tier by tier and
 * leave year by leave year: its own grants and every change of terms made for
 * it, from whichever year's lot a decrease came off. Only the tiers that differ.
 */
export function tierChanges(wanted: readonly { tier: string | null; amount: number; expiresOn?: string | null }[], lots: readonly LotRow[], entries: readonly EntryRow[], year: number): TierChange[] {
  const byId = new Map(lots.map((lot) => [lot.id, lot]));
  const tiers = new Map<string, TierChange>();
  const tierOf = (tier: string | null, expires: string | null): TierChange => {
    const key = expires === null ? tierKey(tier) : `${tierKey(tier)}@${expires}`;
    let held = tiers.get(key);
    if (held === undefined) {
      held = { tier, now: 0, was: 0, delta: 0, ...(expires === null ? {} : { expires }) };
      tiers.set(key, held);
    }
    return held;
  };
  for (const lot of wanted) tierOf(lot.tier, laterExpiry(lot.expiresOn ?? null, year)).now += lot.amount;
  for (const lot of lots) {
    if (lot.sourceYear === year && lot.postKey.startsWith('grant:')) {
      tierOf(lot.tier, laterExpiry(lot.date, year)).was += lot.amount;
      continue;
    }
    // What a closed year was given or lost later sits in another year, under this year's name.
    const expires = taggedExpiry(lot.postKey, 'terms', year);
    if (expires !== undefined) tierOf(lot.tier, expires).was += lot.amount;
  }
  // What a change of terms took away for this year, from whichever year's lot it came off.
  for (const entry of entries) {
    const lot = byId.get(entry.lotId);
    const expires = taggedExpiry(entry.postKey, 'terms-out', year);
    if (lot !== undefined && expires !== undefined) tierOf(lot.tier, expires).was -= entry.outUnits;
  }
  return [...tiers.values()].map((one) => ({ ...one, delta: one.now - one.was })).filter((one) => one.delta !== 0);
}

/** The first day the year's lots of a leave year can be taken from. */
export const groupStart = (lots: readonly { from: string }[]): string | undefined => lots.map((lot) => lot.from).sort()[0];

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
    // Each leave year in this calendar year is open or closed on its own: closing a year never closes the leave year that runs on past it.
    const grantsOf = (expires: string | null): LotRow[] => lots.filter((lot) => lot.sourceYear === year && lot.postKey.startsWith('grant:') && laterExpiry(lot.date, year) === expires);
    const closedOf = (expires: string | null): boolean => grantsOf(expires).some((lot) => lot.state !== 'open');
    const starts = (ctx.setup.terms.get(ctx.person.id) ?? []).map((term) => term.from).filter((from) => from >= core.yearStart(year) && from <= core.yearEnd(year)).sort();
    const laterFirst = groupStart([...wanted.filter((lot) => laterExpiry(lot.expiresOn, year) !== null).map((lot) => ({ from: lot.usableFrom })), ...lots.filter((lot) => lot.sourceYear === year && lot.postKey.startsWith('grant:') && laterExpiry(lot.date, year) !== null)]);
    const closed = closedOf(null);
    const into = closed ? core.yearOf(ctx.today) : year;
    // A change that starts in the later leave year is that one's: the earlier one's days come from the change that falls in it.
    const own = laterFirst === undefined ? starts : starts.filter((from) => from < laterFirst);
    const from = closed ? ctx.today : (own.at(-1) ?? core.yearStart(year));
    const until = closed ? untilFor(ctx, ctx.today) : core.yearEnd(year);
    const later = [...new Set(changes.flatMap((one) => (one.expires === undefined ? [] : [one.expires])))].map((expires): TermsPlace & { expires: string } => {
      const shut = closedOf(expires);
      const first = groupStart([...wanted.filter((lot) => lot.expiresOn === expires).map((lot) => ({ from: lot.usableFrom })), ...grantsOf(expires)]) ?? core.yearStart(year);
      return { expires, closed: shut, into: shut ? core.yearOf(ctx.today) : year, from: shut ? ctx.today : (starts.filter((day) => day >= first).at(-1) ?? first), until: shut ? untilFor(ctx, ctx.today) : expires };
    });
    const reason = reasonOf(ctx.request);
    if (changes.some((one) => one.delta < 0) && reason === null) throw new AppError(422, 'LEAVE_REASON_NEEDED', 'This takes days away. Say why, and the person is told.');
    const figures: TermsFigures = { year, closed, into, from, until, tiers: changes, reason, shortBy: 0, ...(later.length === 0 ? {} : { later }) };
    // What it would leave them short of, as the save would see it: a shortfall nobody can refuse goes on the overdraft lot.
    figures.shortBy = shortAfter(lots, entries, (await ctx.kept.days(ctx.person.id)).filter((row) => row.typeId === type.id), figures);
    out.push({ typeId: type.id, figures, sources: lots.filter((lot) => ofYear(lot, year) || lot.sourceYear === into || later.some((place) => place.into === lot.sourceYear)).map((lot) => ({ id: lot.id, left: lot.amount })) });
  }
  return out;
}

/** Where one change lands: the line's own place, or its later leave year's. */
export const placeOf = (figures: TermsPlace & { later?: (TermsPlace & { expires: string })[] | undefined }, change: TierChange): TermsPlace => (change.expires === undefined ? figures : (figures.later?.find((one) => one.expires === change.expires) ?? figures));

/**
 * Which of a year's lots a decrease may take from: with `expires` left out,
 * all its grants (a closed year's difference, landing in the current one);
 * null, the leave year that ends with it; a day, the later one expiring then.
 */
const takesFromLot = (lot: LotRow, year: number, expires: string | null | undefined): boolean => {
  if (lot.postKey.startsWith('grant:')) return expires === undefined || laterExpiry(lot.date, year) === expires;
  return lot.postKey.startsWith(`terms:${termsTag(year, expires)}:`);
};

/** The lots a decrease takes from, newest first, with what each can still give: its own year's grants and its own changes of terms. */
function takenFrom(lots: readonly LotRow[], entries: readonly EntryRow[], year: number, tier: string | null, expires: string | null | undefined): { lot: LotRow; room: number }[] {
  const moved = (id: string): number => entries.filter((entry) => entry.lotId === id).reduce((sum, entry) => sum + entry.outUnits, 0);
  return lots
    .filter((lot) => lot.sourceYear === year && lot.state === 'open' && takesFromLot(lot, year, expires) && tierKey(lot.tier) === tierKey(tier))
    .sort((a, b) => (a.from === b.from ? core.compareIds(b.id, a.id) : a.from < b.from ? 1 : -1))
    .map((lot) => ({ lot, room: Math.max(0, lot.amount - moved(lot.id)) }));
}

/** Where a decrease lands, lot by lot. Throws when the year has too little to take it from. */
export function takes(lots: readonly LotRow[], entries: readonly EntryRow[], year: number, tier: string | null, units: number, expires?: string | null): { lotId: string; units: number }[] {
  let need = units;
  const out: { lotId: string; units: number }[] = [];
  for (const { lot, room } of takenFrom(lots, entries, year, tier, expires)) {
    if (need <= 0) break;
    const take = Math.min(need, room);
    if (take <= 0) continue;
    out.push({ lotId: lot.id, units: take });
    need -= take;
  }
  if (need > 0) throw new AppError(409, 'LEAVE_TERMS_TOO_LITTLE', `${String(year)} has too few days left on its lots to take this from.`, { year, missing: need });
  return out;
}

/** The leave year a decrease of an open place takes from; a closed one's comes off the current year's lots, as it always has. */
const fromLeaveYear = (place: TermsPlace, change: TierChange): string | null | undefined => (place.closed ? undefined : (change.expires ?? null));

function shortAfter(lots: readonly LotRow[], entries: readonly EntryRow[], days: Parameters<typeof replayDays>[0], figures: TermsFigures): number {
  const next = [...lots];
  const out = [...entries];
  for (const change of figures.tiers) {
    const place = placeOf(figures, change);
    if (change.delta > 0) {
      next.push({ id: `terms:${tierKey(change.tier)}${change.expires === undefined ? '' : `@${change.expires}`}`, typeId: '', balanceId: null, tier: change.tier, sourceYear: place.into, from: place.from, date: place.until, state: 'open', amount: change.delta, earn: null, postKey: `terms:${String(place.into)}:` });
      continue;
    }
    // A year not opened yet is opened before the decrease lands: until then it shows nothing to take.
    if (!lots.some((lot) => lot.sourceYear === place.into && lot.postKey.startsWith('grant:'))) continue;
    for (const one of takes(lots, out, place.into, change.tier, -change.delta, fromLeaveYear(place, change))) out.push({ lotId: one.lotId, kind: 'terms', inUnits: 0, outUnits: one.units, postKey: 'terms-out:preview' });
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
      hash: { kind: 'terms', person: ctx.person.id, type: typeId, year, policyVersion: null, termVersion: termVersionOf(ctx.setup, ctx.person.id), noticeId: null, carry: 0, lapse: 0, held: 0, sources, extra: [JSON.stringify(figures.tiers), figures.closed ? 'closed' : 'open', figures.into, figures.from, figures.until, ...(figures.later === undefined ? [] : [JSON.stringify(figures.later)])] },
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
    const opening = [...new Set(figures.tiers.map((change) => placeOf(figures, change)).filter((place) => place.closed).map((place) => place.into))];
    if (opening.length > 0) await openYears(apply, opening);
    for (const change of figures.tiers) {
      const place = placeOf(figures, change);
      const tag = termsTag(figures.year, change.expires);
      if (change.delta > 0) {
        applied.made.push(await postLot(apply, { postKey: `terms:${tag}:${lineId}:${tierKey(change.tier)}`, tier: change.tier, year: place.into, from: place.from, date: place.until, amount: change.delta, reason: why, runLineId: lineId }));
        continue;
      }
      const lots = await ctx.kept.lots(ctx.person.id, planned.typeId!);
      for (const one of takes(lots, await ctx.kept.entries(lots.map((lot) => lot.id)), place.into, change.tier, -change.delta, fromLeaveYear(place, change))) {
        const key = `terms-out:${tag}:${lineId}:${one.lotId}`;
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
