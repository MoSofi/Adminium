// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE YEAR CLOSE. Each person's days of a year carry, lapse through the gate,
 * or are held. A closed year never reopens: what changes later is a correction
 * in the year it is noticed.
 */
import { leaveCore as core } from '@adminium/manifest';

import { AppError, ValidationFailedError } from '../../errors.js';
import { policyOn, presetFor, todayOf, type LeaveSetup } from '../facts.js';
import { replayDays, replayLots } from '../replay-input.js';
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

async function closeFor(ctx: RunPerson, year: number): Promise<{ typeId: string; line: core.CloseLine; policyVersion: number | null }[]> {
  const out: { typeId: string; line: core.CloseLine; policyVersion: number | null }[] = [];
  const preset = presetFor(ctx.setup, ctx.person.id);
  const policy = policyOn(ctx.setup, ctx.person.id, core.yearEnd(year));
  const stored = await ctx.kept.days(ctx.person.id);
  const discreet = stored.filter((row) => row.live && row.state !== 'pending' && ctx.setup.types.get(row.typeId)?.discreet === true);
  for (const type of ctx.setup.types.values()) {
    if (!type.isBalance) continue;
    const lots = await ctx.kept.lots(ctx.person.id, type.id);
    if (lots.length === 0) continue;
    const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
    const state = core.leaveState({ lots: replayLots(lots, entries), days: replayDays(stored.filter((row) => row.typeId === type.id)), today: ctx.today });
    const leftOf = new Map(state.lots.map((lot) => [lot.id, lot.left]));
    const kinds = new Map(replayLots(lots, entries).map((lot) => [lot.id, lot.kind]));
    const notice = await noticesFor(ctx, type.id, year, policy?.graceDays ?? preset?.graceDays ?? 0);
    const reason = reasonsOf(ctx.request, year).get(ctx.person.id) ?? null;
    const months = preset?.holdLimitMonths ?? null;
    const line = core.closeLine({
      year,
      today: ctx.today,
      lots: lots.map((lot) => ({ id: lot.id, kind: kinds.get(lot.id) ?? 'grant', tier: lot.tier, from: lot.from, date: lot.date, state: lot.state, sourceYear: lot.sourceYear, amount: lot.amount, left: leftOf.get(lot.id) ?? 0 })),
      carry: preset?.carry ?? null,
      reason,
      notice,
      minNoticeDays: policy?.minNoticeDays ?? preset?.minNoticeDays ?? 0,
      awayBetween: (from, to) => discreet.some((row) => from <= row.day && row.day <= to),
      holdLimit: months === null ? null : core.holdLimitDay(year, months),
    });
    if (line.stage !== 'none') out.push({ typeId: type.id, line, policyVersion: policy?.version ?? null });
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
    return lines.map(({ typeId, line, policyVersion }): PlannedLine => ({
      personId: ctx.person.id,
      typeId,
      hash: { kind: 'close', person: ctx.person.id, type: typeId, year, policyVersion, termVersion: termVersionOf(ctx), noticeId: line.noticeId, carry: line.carry, lapse: line.lapse, held: line.held, sources: line.sources.map((one) => ({ id: one.id, left: one.left })), extra: [line.stage, line.until] },
      figures: { ...line },
    }));
  },
  post() {
    throw new AppError(501, 'LEAVE_RUN_NOT_BUILT', 'Closing a year is not built yet.');
  },
  undo() {
    throw new AppError(501, 'LEAVE_RUN_NOT_BUILT', 'Undoing a close is not built yet.');
  },
};
