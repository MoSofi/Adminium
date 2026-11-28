// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SOMEBODY LEAVING. One line for one person and their last day:
 *  - nothing is earned after it: each year from the last day's on that has been
 *    opened is cut to it, as a change of terms cuts a year (no lot's amount
 *    changes; the cut is an entry, so a later change of terms counts it);
 *  - leave after it goes: a waiting request that reaches past it is closed,
 *    approved leave after it is closed, approved leave across it ends on it,
 *    a change asked for past it is closed, and public-holiday rows after it go;
 *  - their row's `left_on` is the last day, and their access ends at the end
 *    of it where they are, set through the app's people door.
 * The line's figures are the days owed when they leave, said as plain figures
 * (earned, carried, taken, the difference), never as a debt.
 *
 * A leaving is HR's alone until it is announced, and announcing can't be taken
 * back. The preview runs any time; applying needs `announced: true`, unless the
 * leaving is `quiet` (a death in service), when nobody is told anything. Undo
 * puts the leave and the dates back and tells nobody.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../../crud/mask.js';
import { dayOf } from '../../crud/states.js';
import { AppError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { applyReplay, postEntry, postLot } from '../apply.js';
import { lotsToOpen, type LeaveSetup } from '../facts.js';
import { tellPeople } from '../notices.js';
import { replayDays, replayLots } from '../replay-input.js';
import type { DayRow, EntryRow, LotRow } from '../rows.js';
import { stampAfter } from '../stamp.js';
import { applyContextOf } from './context.js';
import { groupStart, laterExpiry, takes, termsTag, tierChanges, tierKey, type TierChange } from './terms.js';
import type { PlannedLine, RunKind, RunPerson, RunRequest, StoredLine } from './types.js';

/** What happens to one of their requests. */
interface RequestChange {
  id: string;
  status: string;
  first_day: string;
  last_day: string;
  /** `closed`: the whole request goes. `ends`: it ends on the last day. `ask-closed`: only a change asked for past it goes. */
  to: 'closed' | 'ends' | 'ask-closed';
}

/** The days owed when they leave, for one type with a balance, over the leave year their last day is in, with all they still had from before it. */
interface StatementLine {
  typeId: string;
  code: string;
  year: number;
  /**
   * The first day of that leave year, where it is not the calendar year
   * (France's 1 June, Denmark's 1 September): earned is that leave year's,
   * carried is what the person still had from before it on that day, and taken
   * is what they took from that day on. Left out, the leave year is `year`.
   */
  since?: string | undefined;
  earned: number;
  carried: number;
  taken: number;
  /** Asked for and not decided, on or before the last day: not in the difference. */
  pending: number;
  difference: number;
}

interface LeaverFigures {
  lastDay: string;
  announced: boolean;
  quiet: boolean;
  requests: RequestChange[];
  /** Day rows after the last day, and those of requests that close, that give up their slot. */
  releases: string[];
  cuts: { typeId: string; year: number; tiers: TierChange[] }[];
  statement: StatementLine[];
}

/** What applying wrote over, so that undo can put it back. */
interface Applied {
  requests: Row[];
  days: { id: string; live: boolean; state: string; returnedAt: string | null }[];
  lots: string[];
  entries: string[];
  leftOn: string | null;
  access: boolean;
}

const NO_PROPOSAL = { proposal_first_day: null, proposal_last_day: null, proposal_first_part: null, proposal_last_part: null } as const;
const REQUEST_FIELDS = ['status', 'step', 'last_day', 'last_part', 'units', 'units_frozen', 'proposal_first_day', 'proposal_last_day', 'proposal_first_part', 'proposal_last_part'] as const;
const EVENT_OF: Readonly<Record<RequestChange['to'], string>> = { closed: 'leaving-closed', ends: 'leaving-ended', 'ask-closed': 'leaving-change-closed' };

interface LeaverInput {
  lastDay: string;
  announced: boolean;
  quiet: boolean;
}

function inputOf(request: RunRequest): LeaverInput {
  const input = request.input ?? {};
  const lastDay = input['last_day'];
  if (typeof lastDay !== 'string' || !core.isCivilDay(lastDay)) throw new ValidationFailedError('Choose their last day.', { fields: { last_day: { code: 'required' } } });
  const flag = (name: string): boolean => {
    const value = input[name];
    if (value === undefined || value === null) return false;
    if (typeof value !== 'boolean') throw new ValidationFailedError('That is a yes or no.', { fields: { [name]: { code: 'invalid' } } });
    return value;
  };
  return { lastDay, announced: flag('announced'), quiet: flag('quiet') };
}

function personOf(request: RunRequest): string {
  const id = request.scope?.employee_id;
  if (id === undefined || id === '') throw new ValidationFailedError('Say who is leaving.', { fields: { employee_id: { code: 'required' } } });
  return id;
}

const termVersionOf = (setup: LeaveSetup, personId: string): string => (setup.terms.get(personId) ?? []).map((term) => `${term.from}/${term.to ?? ''}/${term.patternId}/${String(term.share)}`).join(',');

/** Their requests that the leaving changes, by what it does to each. */
async function requestChanges(ctx: RunPerson, lastDay: string): Promise<RequestChange[]> {
  const out: RequestChange[] = [];
  for (const row of await ctx.kept.requestsIn(ctx.target.table, ctx.person.id, ['pending', 'approved'])) {
    const [first, last] = [dayOf(row['first_day']), dayOf(row['last_day'])];
    if (first === null || last === null) continue;
    const base = { id: String(row['id']), status: String(row['status']), first_day: first, last_day: last };
    if (row['status'] === 'pending') {
      if (last > lastDay) out.push({ ...base, to: 'closed' });
      continue;
    }
    if (first > lastDay) out.push({ ...base, to: 'closed' });
    else if (last > lastDay) out.push({ ...base, to: 'ends' });
    else {
      // A change asked for that would run past the last day can't be decided now; giving the leave up still can.
      const proposed = dayOf(row['proposal_last_day']);
      if (proposed !== null && proposed > lastDay) out.push({ ...base, to: 'ask-closed' });
    }
  }
  return out;
}

/**
 * The years from the last day's on that have been opened, each cut to the
 * last day. A closed one can't be. Where a leave year starts later than
 * January, the one the last day is in may have begun the calendar year
 * before: that year's later lot is cut too, and only it.
 */
function cutsOf(ctx: RunPerson, typeId: string, lots: readonly LotRow[], entries: readonly EntryRow[], lastDay: string): { typeId: string; year: number; tiers: TierChange[] }[] {
  const type = ctx.setup.types.get(typeId)!;
  const from = core.yearOf(lastDay);
  const grants = (year: number) => lots.filter((lot) => lot.postKey.startsWith('grant:') && lot.sourceYear === year);
  const years = [...new Set(lots.filter((lot) => lot.postKey.startsWith('grant:') && lot.sourceYear >= from - 1).map((lot) => lot.sourceYear))].sort((a, b) => a - b);
  const out: { typeId: string; year: number; tiers: TierChange[] }[] = [];
  const refuse = (year: number) => new AppError(409, 'LEAVE_YEAR_CLOSED', `${String(year)} has been closed, so a leaving in it can't change it. Undo that close first.`, { year });
  for (const year of years) {
    const groups = new Set(grants(year).map((lot) => laterExpiry(lot.date, year)));
    const shut = (expires: string | null) => grants(year).some((lot) => laterExpiry(lot.date, year) === expires && lot.state !== 'open');
    // A year that is one leave year is closed whole, changed or not.
    if (year >= from && groups.size <= 1 && grants(year).some((lot) => lot.state !== 'open')) throw refuse(year);
    const all = tierChanges(lotsToOpen(ctx.setup, ctx.person.id, type, year, lastDay), lots, entries, year);
    const tiers = year < from ? all.filter((one) => one.expires !== undefined) : all;
    if (groups.size > 1 || year < from) for (const one of tiers) if (shut(one.expires ?? null)) throw refuse(year);
    if (tiers.length > 0) out.push({ typeId, year, tiers });
  }
  return out;
}

/** Where a leaving's extra days for a year's leave year go: from that leave year's first day to the day its lots expire. */
function cutPlace(lots: readonly LotRow[], year: number, expires: string | undefined): { from: string; date: string } {
  if (expires === undefined) return { from: core.yearStart(year), date: core.yearEnd(year) };
  return { from: groupStart(lots.filter((lot) => lot.postKey.startsWith('grant:') && lot.sourceYear === year && lot.date === expires)) ?? core.yearStart(year), date: expires };
}

/** The lots and entries a type would have with its cuts posted, in memory. */
function withCuts(lots: readonly LotRow[], entries: readonly EntryRow[], cuts: readonly { year: number; tiers: TierChange[] }[]): { lots: LotRow[]; entries: EntryRow[] } {
  const next = [...lots];
  const out = [...entries];
  for (const cut of cuts) {
    for (const change of cut.tiers) {
      const tag = termsTag(cut.year, change.expires);
      if (change.delta > 0) {
        const place = cutPlace(lots, cut.year, change.expires);
        next.push({ id: `leaving:${tag}:${tierKey(change.tier)}`, typeId: '', balanceId: null, tier: change.tier, sourceYear: cut.year, from: place.from, date: place.date, state: 'open', amount: change.delta, earn: null, postKey: `terms:${tag}:leaving` });
        continue;
      }
      for (const one of takes(lots, out, cut.year, change.tier, -change.delta, change.expires ?? null)) out.push({ lotId: one.lotId, kind: 'terms', inUnits: 0, outUnits: one.units, postKey: `terms-out:${tag}:leaving` });
    }
  }
  return { lots: next, entries: out };
}

/** Whether a lot still counts for the person on their last day, whatever its year. */
const stillTheirs = (lot: core.StateLot, since: string, lastDay: string): boolean =>
  lot.from <= lastDay && (lot.state !== 'sealed' || (lot.date !== null && lot.date >= since));

/**
 * The days owed for one type, from the replay of what the run would leave,
 * over the calendar year of the last day. Earned is that year's own lots, less
 * what was cut from them. Carried is everything else the person still had on
 * its first day, whatever its year: a carried lot, a lot held past its date
 * (the gate kept it from lapsing), one that never expires, one whose year was
 * never closed (a leaver is in no close after this), restored days, less a
 * shortfall an earlier year left on its overdraft. Taken and pending are the
 * year's days, covered or not; the difference is what is left of all of it.
 */
function statementOf(ctx: RunPerson, typeId: string, lots: readonly LotRow[], entries: readonly EntryRow[], days: readonly DayRow[], lastDay: string): StatementLine | null {
  const type = ctx.setup.types.get(typeId)!;
  const year = core.yearOf(lastDay);
  const since = core.yearStart(year);
  const asOf = core.addDays(lastDay, 1);
  const virtual = (wanted: number): core.StateLot[] => lotsToOpen(ctx.setup, ctx.person.id, type, wanted, lastDay).map((lot, index) => ({ id: `virtual:${String(wanted)}:${String(index)}`, kind: 'grant', year: wanted, tier: lot.tier, from: lot.usableFrom, date: lot.expiresOn, state: 'open', amount: lot.amount, earn: lot.earn ?? null }));
  const stateLots = replayLots(lots, entries);
  const replayed = replayDays(days);
  const state = core.leaveState({ lots: stateLots, days: replayed, today: asOf, openYear: virtual, alsoYears: [year] });
  const grants = new Set(lots.filter((lot) => lot.postKey.startsWith('grant:')).map((lot) => lot.id));
  const split = leaveYearStatement(state, (lot) => grants.has(lot.id) || lot.id.startsWith('virtual:'), entries, days, lastDay);
  if (split !== null) return { typeId, code: type.code, year, ...split };
  const own = state.lots.filter((lot) => lot.year === year && lot.kind !== 'carry' && lot.kind !== 'restore' && lot.kind !== 'overdraft');
  const ownIds = new Set(own.map((lot) => lot.id));
  const before = state.lots.filter((lot) => !ownIds.has(lot.id) && stillTheirs(lot, since, lastDay));
  const counted = new Set([...ownIds, ...before.map((lot) => lot.id)]);
  const short = new Set(state.result.overdraft.map((use) => use.lotId));
  const shortBefore = state.result.overdraft.filter((use) => use.year < year).reduce((sum, use) => sum + use.units, 0);
  const shortAll = state.result.overdraft.reduce((sum, use) => sum + use.units, 0);
  if (!state.years.some((one) => one.year === year) && before.length === 0 && shortAll === 0) return null;
  const dayOf = new Map(replayed.map((row) => [row.id, row]));
  const inYear = state.result.charges.filter((charge) => (counted.has(charge.lotId) || short.has(charge.lotId)) && (dayOf.get(charge.dayId)?.day ?? '') >= since);
  const usedSince = (id: string): number => inYear.filter((charge) => charge.lotId === id).reduce((sum, charge) => sum + charge.units, 0);
  const standing = (wanted: 'taken' | 'pending'): number => inYear.filter((charge) => core.dayStanding(dayOf.get(charge.dayId)!, asOf) === wanted).reduce((sum, charge) => sum + charge.units, 0);
  const restored = state.result.restores.reduce((sum, post) => sum + post.units, 0);
  // What the year gave, less what was cut from it: its own lots only, never what was carried in or handed back.
  const earned = own.reduce((sum, lot) => sum + lot.amount, 0) - entries.filter((entry) => entry.kind === 'terms' && ownIds.has(entry.lotId)).reduce((sum, entry) => sum + entry.outUnits, 0);
  return {
    typeId,
    code: type.code,
    year,
    earned,
    carried: before.reduce((sum, lot) => sum + lot.left + usedSince(lot.id), 0) + restored - shortBefore,
    taken: standing('taken'),
    pending: standing('pending'),
    difference: [...own, ...before].reduce((sum, lot) => sum + lot.left, 0) + restored - shortAll,
  };
}

/**
 * The statement over a leave year that is not the calendar year: null when
 * the person's leave years are calendar years. That leave year is the one of
 * the last day's grant: its own lots (each piece expires on the same day) are
 * what it earned; what else could still be taken on the last day (the leave
 * year before, still in its time to be taken, and what was carried) is what
 * was carried, as it stood on the leave year's first day.
 */
function leaveYearStatement(state: core.LeaveStanding, isGrant: (lot: core.StateLot) => boolean, entries: readonly EntryRow[], days: readonly DayRow[], lastDay: string): Pick<StatementLine, 'since' | 'earned' | 'carried' | 'taken' | 'pending' | 'difference'> | null {
  const year = core.yearOf(lastDay);
  if (!state.lots.some((lot) => isGrant(lot) && laterExpiry(lot.date, lot.year) !== null)) return null;
  const current = state.lots.filter((lot) => isGrant(lot) && lot.year === year && lot.from <= lastDay).sort((a, b) => (a.from < b.from ? 1 : -1))[0];
  const expires = current?.date ?? null;
  if (expires === null) return null;
  const own = state.lots.filter((lot) => lot.kind !== 'carry' && lot.kind !== 'restore' && lot.kind !== 'overdraft' && lot.date === expires);
  const ownIds = new Set(own.map((lot) => lot.id));
  const since = groupStart(own)!;
  // A held lot stays the person's past its date: the gate kept those days from lapsing.
  const before = state.lots.filter((lot) => !ownIds.has(lot.id) && lot.kind !== 'overdraft' && lot.state !== 'sealed' && lot.from <= lastDay && (lot.state === 'held' || lot.date === null || lot.date >= lastDay));
  const counted = new Set([...ownIds, ...before.map((lot) => lot.id)]);
  const dayOf = new Map(days.map((row) => [row.id, row]));
  const asOf = core.addDays(lastDay, 1);
  const inYear = state.result.charges.filter((charge) => counted.has(charge.lotId) && (dayOf.get(charge.dayId)?.day ?? '') >= since);
  const usedSince = (id: string): number => inYear.filter((charge) => charge.lotId === id).reduce((sum, charge) => sum + charge.units, 0);
  const standing = (wanted: 'taken' | 'pending'): number => inYear.filter((charge) => core.dayStanding(dayOf.get(charge.dayId)!, asOf) === wanted).reduce((sum, charge) => sum + charge.units, 0);
  const overdraft = new Set(state.result.overdraft.map((use) => use.lotId));
  const short = state.result.charges.filter((charge) => overdraft.has(charge.lotId) && (dayOf.get(charge.dayId)?.day ?? '') >= since).reduce((sum, charge) => sum + charge.units, 0);
  const earned = own.reduce((sum, lot) => sum + lot.amount, 0) - entries.filter((entry) => entry.kind === 'terms' && ownIds.has(entry.lotId)).reduce((sum, entry) => sum + entry.outUnits, 0);
  const restored = state.result.restores.reduce((sum, post) => sum + post.units, 0);
  return {
    since,
    earned,
    carried: before.reduce((sum, lot) => sum + lot.left + usedSince(lot.id), 0),
    taken: standing('taken'),
    pending: standing('pending'),
    difference: [...own, ...before].reduce((sum, lot) => sum + lot.left, 0) - short + restored,
  };
}

async function planFor(ctx: RunPerson): Promise<{ figures: LeaverFigures; sources: { id: string; left: number }[] }> {
  const { lastDay, announced, quiet } = inputOf(ctx.request);
  const person = ctx.person;
  if (person.leftOn !== null) throw new AppError(409, 'LEAVE_ALREADY_LEFT', `${person.name} already left on ${person.leftOn}. Undo that run first.`, { left_on: person.leftOn });
  if (person.started !== null && lastDay < person.started) throw new ValidationFailedError('Their last day is before they started.', { fields: { last_day: { code: 'before-start' } } });
  const requests = await requestChanges(ctx, lastDay);
  const closing = new Set(requests.filter((one) => one.to === 'closed').map((one) => one.id));
  const ending = new Set(requests.filter((one) => one.to === 'ends').map((one) => one.id));
  const stored = await ctx.kept.days(person.id);
  const releases = stored
    .filter((row) => row.live && (row.requestId === null ? row.kind === 'holiday' && row.day > lastDay : closing.has(row.requestId) || (ending.has(row.requestId) && row.day > lastDay)))
    .map((row) => row.id);
  const released = new Set(releases);
  const after = stored.map((row) => (released.has(row.id) ? { ...row, live: false, state: 'closed' } : row));
  const cuts: LeaverFigures['cuts'] = [];
  const statement: StatementLine[] = [];
  const sources: { id: string; left: number }[] = [];
  for (const type of ctx.setup.types.values()) {
    if (!type.isBalance) continue;
    const lots = await ctx.kept.lots(person.id, type.id);
    const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
    const own = cutsOf(ctx, type.id, lots, entries, lastDay);
    cuts.push(...own);
    const posted = withCuts(lots, entries, own);
    const line = statementOf(ctx, type.id, posted.lots, posted.entries, after.filter((row) => row.typeId === type.id), lastDay);
    if (line !== null && (line.earned !== 0 || line.carried !== 0 || line.taken !== 0 || line.difference !== 0 || lots.length > 0)) statement.push(line);
    // Every lot the statement can count, whatever its year.
    for (const lot of lots) if (lot.sourceYear >= core.yearOf(lastDay) - 1 || lot.state !== 'sealed') sources.push({ id: lot.id, left: lot.amount });
  }
  return { figures: { lastDay, announced, quiet, requests, releases, cuts, statement }, sources };
}

export const leaverRun: RunKind = {
  check(request) {
    personOf(request);
    inputOf(request);
  },
  // The year of their last day.
  runYear: (request) => core.yearOf(inputOf(request).lastDay),
  checkApply(request) {
    const { announced, quiet } = inputOf(request);
    // Until it is announced only HR knows of it, and applying would close the person's leave.
    if (!announced && !quiet) throw new AppError(409, 'LEAVE_NOT_ANNOUNCED', 'Announce the leaving first: until then only HR knows of it.');
  },
  people(request, setup) {
    const id = personOf(request);
    if (!setup.people.has(id)) throw new NotFoundError('That person is not here.');
    return [id];
  },
  async plan(ctx) {
    const { figures, sources } = await planFor(ctx);
    return [
      {
        personId: ctx.person.id,
        typeId: null,
        hash: {
          kind: 'leaver',
          person: ctx.person.id,
          type: null,
          year: core.yearOf(figures.lastDay),
          policyVersion: null,
          termVersion: termVersionOf(ctx.setup, ctx.person.id),
          noticeId: null,
          carry: 0,
          lapse: 0,
          held: 0,
          sources,
          extra: [figures.lastDay, figures.announced ? 1 : 0, figures.quiet ? 1 : 0, JSON.stringify(figures.requests.map((one) => [one.id, one.to])), JSON.stringify([...figures.releases].sort()), JSON.stringify(figures.cuts)],
        },
        figures: { ...figures },
      } satisfies PlannedLine,
    ];
  },
  async post(ctx, planned, lineId) {
    const figures = planned.figures as unknown as LeaverFigures;
    const table = ctx.target.table;
    const applied: Applied = { requests: [], days: [], lots: [], entries: [], leftOn: ctx.person.leftOn, access: false };
    const stored = new Map((await ctx.kept.days(ctx.person.id)).map((row) => [row.id, row]));
    const types = new Set<string>();
    // A day gives up its slot first, in its own statement: Postgres checks the key per statement.
    for (const id of figures.releases) {
      const row = stored.get(id);
      if (row === undefined) continue;
      applied.days.push({ id, live: row.live, state: row.state, returnedAt: row.returnedAt === null ? null : String(row.returnedAt) });
      types.add(row.typeId);
      await ctx.kept.update('leaveDays', id, { live: null, state: 'closed', returned_at: ctx.at });
    }
    const rows = new Map((await ctx.kept.requestRows(table, figures.requests.map((one) => one.id))).map((row) => [String(row['id']), row]));
    const days = await ctx.kept.days(ctx.person.id);
    for (const change of figures.requests) {
      const row = rows.get(change.id);
      if (row === undefined) continue;
      applied.requests.push({ id: change.id, ...Object.fromEntries(REQUEST_FIELDS.map((name) => [name, name.endsWith('_day') ? dayOf(row[name]) : (row[name] ?? null)])) });
      const stamp = stampAfter(row['updated_at'], Date.parse(ctx.at));
      let values: Row;
      if (change.to === 'closed') values = { status: 'closed', step: null, ...NO_PROPOSAL, updated_at: stamp };
      else if (change.to === 'ask-closed') values = { ...NO_PROPOSAL, updated_at: stamp };
      else {
        const kept = days.filter((day) => day.requestId === change.id && day.live);
        const units = kept.reduce((sum, day) => sum + day.units, 0);
        const onLast = kept.filter((day) => day.day === figures.lastDay).map((day) => day.part);
        const frozen = row['units_frozen'] === null || row['units_frozen'] === undefined ? null : units;
        values = { last_day: figures.lastDay, last_part: onLast.length === 1 && onLast[0] === 'am' ? 'am' : 'full', units, ...(frozen === null ? {} : { units_frozen: frozen }), ...NO_PROPOSAL, updated_at: stamp };
      }
      await ctx.kept.updateRequest(table, change.id, values);
      const to = typeof values['status'] === 'string' ? values['status'] : String(row['status']);
      await ctx.kept.insert('events', { request_id: change.id, person_user_id: ctx.person.userId, kind: EVENT_OF[change.to], by_user_id: ctx.by, as_role: 'hr', from_state: row['status'] ?? null, to_state: to, data: { last_day: figures.lastDay, line: lineId }, at: ctx.at });
    }
    const touched = new Map<string, string[]>();
    for (const cut of figures.cuts) {
      const apply = applyContextOf(ctx, cut.typeId);
      types.add(cut.typeId);
      const mine = touched.get(cut.typeId) ?? [];
      touched.set(cut.typeId, mine);
      const why = `Leaving on ${figures.lastDay}`;
      for (const change of cut.tiers) {
        const tag = termsTag(cut.year, change.expires);
        const lots = await ctx.kept.lots(ctx.person.id, cut.typeId);
        if (change.delta > 0) {
          const place = cutPlace(lots, cut.year, change.expires);
          const id = await postLot(apply, { postKey: `terms:${tag}:leaving-${lineId}:${tierKey(change.tier)}`, tier: change.tier, year: cut.year, from: place.from, date: place.date, amount: change.delta, reason: why, runLineId: lineId });
          applied.lots.push(id);
          mine.push(id);
          continue;
        }
        for (const one of takes(lots, await ctx.kept.entries(lots.map((lot) => lot.id)), cut.year, change.tier, -change.delta, change.expires ?? null)) {
          const key = `terms-out:${tag}:leaving-${lineId}:${one.lotId}`;
          await postEntry(apply, { lotId: one.lotId, kind: 'terms', inUnits: 0, outUnits: one.units, reason: why, postKey: key, runLineId: lineId });
          applied.entries.push(key);
          mine.push(one.lotId);
        }
      }
    }
    for (const typeId of types) if (ctx.setup.types.get(typeId)?.isBalance === true) await applyReplay(applyContextOf(ctx, typeId), { mode: 'absorb', touched: touched.get(typeId) ?? [] });
    await ctx.kept.setLeftOn(ctx.person.id, figures.lastDay);
    // Last, so that a refusal (their own account, a console role) takes everything back with it.
    const access = await ctx.deps.leaverAccess?.(ctx.db, { connectionId: ctx.target.connectionId, peopleTable: ctx.target.view.table(ctx.rule.tables.people).id, employeeId: ctx.person.id, lastDay: figures.lastDay, actorId: ctx.by, at: Date.parse(ctx.at) });
    applied.access = access !== null && access !== undefined && access.userId !== null;
    await ctx.kept.update('runLines', lineId, { figures: { ...planned.figures, request: { ...(ctx.request.scope === undefined ? {} : { scope: ctx.request.scope }), ...(ctx.request.input === undefined ? {} : { input: ctx.request.input }) }, applied } });
    ctx.deps.invalidate?.(ctx.target.connectionId, ctx.rule.tables.people);
    if (figures.quiet) return [];
    return tellPeople(ctx.db, { target: ctx.target, kept: ctx.kept, setup: ctx.setup, at: ctx.at }, ctx.deps, { kind: 'adjusted', requestId: null, step: null, key: `leaving-${lineId}` }, [{ personId: ctx.person.id, reason: 'yours' }]);
  },
  async undo(ctx, stored) {
    return undoLeaving(ctx, stored);
  },
};

/** The leaving taken back: their leave, their dates and their access as they were. Refused if a slot has been taken since or the days are spent. */
async function undoLeaving(ctx: RunPerson, stored: StoredLine): Promise<(() => void)[]> {
  const applied = stored.figures['applied'] as Applied | undefined;
  if (applied === undefined) throw new AppError(409, 'LEAVE_RUN_NOT_APPLIED', 'This line is not applied.');
  const rows = await ctx.kept.days(ctx.person.id);
  const restoring = new Set(applied.days.filter((one) => one.live).map((one) => one.id));
  for (const was of applied.days.filter((one) => one.live)) {
    const row = rows.find((one) => one.id === was.id);
    const taken = row === undefined || rows.some((other) => other.live && other.id !== was.id && !restoring.has(other.id) && other.day === row.day && other.part === row.part);
    if (taken) throw new AppError(409, 'LEAVE_RUN_MOVED_SINCE', 'Days recorded since have moved these days. Post a correction instead.');
  }
  const made = new Set(applied.lots);
  // In memory first: with the cut gone and the days back, the person must not be shorter than now.
  const back = rows.map((row) => {
    const was = applied.days.find((one) => one.id === row.id);
    return was === undefined ? row : { ...row, live: was.live, state: was.state };
  });
  const types = new Set([...rows.filter((row) => applied.days.some((one) => one.id === row.id)).map((row) => row.typeId)]);
  for (const type of ctx.setup.types.values()) {
    if (!type.isBalance) continue;
    const lots = await ctx.kept.lots(ctx.person.id, type.id);
    const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
    const madeHere = lots.filter((lot) => made.has(lot.id));
    if (madeHere.length > 0 || entries.some((entry) => applied.entries.includes(entry.postKey))) types.add(type.id);
    if (!types.has(type.id)) continue;
    const keys = new Set([...applied.entries, ...madeHere.map((lot) => `in:${lot.postKey}`)]);
    const mine = (list: readonly DayRow[]) => replayDays(list.filter((row) => row.typeId === type.id));
    const shortNow = core.replayLeave({ mode: 'judge', lots: replayLots(lots, entries), days: mine(rows) }).shortBy;
    const shortLater = core.replayLeave({ mode: 'judge', lots: replayLots(lots.filter((lot) => !made.has(lot.id)), entries.filter((entry) => !keys.has(entry.postKey))), days: mine(back) }).shortBy;
    if (shortLater > shortNow) {
      const spent = (shortLater - shortNow) / core.UNITS_PER_DAY;
      throw new AppError(409, 'LEAVE_RUN_SPENT', `${String(spent)} of these days ${spent === 1 ? 'is' : 'are'} already taken. Post a correction instead.`, { shortBy: shortLater - shortNow });
    }
  }
  // What the cut posted goes.
  const dayIds = rows.map((row) => row.id);
  await ctx.kept.remove('charges', (await ctx.kept.charges(dayIds)).filter((charge) => made.has(charge.lotId)).map((charge) => charge.id));
  const touched = new Set<string>();
  const entryIds: string[] = [];
  for (const typeId of types) {
    const lots = await ctx.kept.lots(ctx.person.id, typeId);
    const keys = [...applied.entries, ...lots.filter((lot) => made.has(lot.id)).map((lot) => `in:${lot.postKey}`)];
    for (const key of keys) {
      const row = await ctx.kept.byPostKey('entries', key);
      if (row !== null && !entryIds.includes(String(row['id']))) {
        entryIds.push(String(row['id']));
        touched.add(String(row['lot_id']));
      }
    }
  }
  await ctx.kept.remove('entries', entryIds);
  await ctx.kept.remove('lots', [...made]);
  // The days hold their slots again.
  const live = ctx.kept.table('leaveDays').columns.get('live')?.logicalType === 'boolean' ? true : 1;
  for (const was of applied.days) await ctx.kept.update('leaveDays', was.id, { live: was.live ? live : null, state: was.state, returned_at: was.returnedAt });
  // The requests as they were, stamped past what was read.
  const stamps = new Map((await ctx.kept.requestRows(ctx.target.table, applied.requests.map((one) => String(one['id'])))).map((row) => [String(row['id']), row]));
  for (const was of applied.requests) {
    const id = String(was['id']);
    const now = stamps.get(id);
    const values = Object.fromEntries(REQUEST_FIELDS.map((name) => [name, was[name] ?? null]));
    await ctx.kept.updateRequest(ctx.target.table, id, { ...values, updated_at: stampAfter(now?.['updated_at'], Date.parse(ctx.at)) });
    await ctx.kept.insert('events', { request_id: id, person_user_id: ctx.person.userId, kind: 'leaving-undone', by_user_id: ctx.by, as_role: 'hr', from_state: now?.['status'] ?? null, to_state: was['status'] ?? null, data: { line: stored.id }, at: ctx.at });
  }
  for (const typeId of types) if (ctx.setup.types.get(typeId)?.isBalance === true) await applyReplay(applyContextOf(ctx, typeId), { mode: 'absorb', touched: [...touched] });
  await ctx.kept.setLeftOn(ctx.person.id, applied.leftOn);
  if (applied.access) await ctx.deps.leaverAccess?.(ctx.db, { connectionId: ctx.target.connectionId, peopleTable: ctx.target.view.table(ctx.rule.tables.people).id, employeeId: ctx.person.id, lastDay: null, actorId: ctx.by, at: Date.parse(ctx.at) });
  ctx.deps.invalidate?.(ctx.target.connectionId, ctx.rule.tables.people);
  return [];
}

