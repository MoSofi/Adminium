// SPDX-License-Identifier: AGPL-3.0-only
/** A person's lots of one type with what each has left today, as the close and its notices read them. */
import { leaveCore as core } from '@adminium/manifest';

import { virtualYear, type LeaveTypeFacts } from '../facts.js';
import { replayDays, replayLots } from '../replay-input.js';
import type { DayRow } from '../rows.js';
import type { RunPerson } from './types.js';

/**
 * Every stored lot, replayed against the person's days. With `year`, a year
 * nobody has opened yet reads as the lots it would open with, written nowhere.
 */
export async function closeLotsOf(ctx: Pick<RunPerson, 'kept' | 'person' | 'setup' | 'today'>, type: LeaveTypeFacts, days: readonly DayRow[], year?: number): Promise<core.CloseLot[]> {
  const lots = await ctx.kept.lots(ctx.person.id, type.id);
  const entries = await ctx.kept.entries(lots.map((lot) => lot.id));
  const state = core.leaveState({
    lots: replayLots(lots, entries),
    days: replayDays(days.filter((row) => row.typeId === type.id)),
    today: ctx.today,
    ...(year === undefined ? {} : { openYear: virtualYear(ctx.setup, ctx.person.id, type), alsoYears: [year] }),
  });
  const stored = new Map(lots.map((lot) => [lot.id, lot]));
  return state.lots.map((lot) => ({ id: lot.id, kind: lot.kind, tier: lot.tier ?? null, from: lot.from, date: lot.date, state: lot.state, sourceYear: stored.get(lot.id)?.sourceYear ?? lot.year, amount: lot.amount, left: lot.left }));
}
