// SPDX-License-Identifier: AGPL-3.0-only
/** The kept rows of a person, in the words of the pure replay. */
import { leaveCore as core } from '@adminium/manifest';

import type { DayRow, EntryRow, LotRow } from './rows.js';

/** What a lot's entries add up to, in the replay's words. */
export function replayLots(lots: readonly LotRow[], entries: readonly EntryRow[]): core.StateLot[] {
  return lots.map((lot) => {
    const own = entries.filter((entry) => entry.lotId === lot.id);
    const sum = (...kinds: string[]) => own.filter((entry) => kinds.includes(entry.kind)).reduce((total, entry) => total + entry.outUnits, 0);
    const prefix = lot.postKey.split(':')[0] ?? 'grant';
    const kind: core.LotKind = prefix === 'carry' || prefix === 'toil' || prefix === 'restore' || prefix === 'correction' || prefix === 'overdraft' ? prefix : 'grant';
    return {
      id: lot.id,
      kind,
      // A carried lot keeps the year it came from, and counts in the year it was carried into.
      year: kind === 'carry' ? lot.sourceYear + 1 : lot.sourceYear || core.yearOf(lot.from),
      tier: lot.tier,
      from: lot.from,
      date: lot.date,
      state: lot.state,
      amount: lot.amount,
      carriedOut: sum('carry-out'),
      // Days a change of terms took away, lent to an earlier year, or taken before go-live leave the lot as days handed back do: they can no longer be spent from it.
      restored: sum('restore-out', 'terms', 'advance', 'opening'),
      lapsed: sum('lapse', 'lapse-fix'),
      restores: own.filter((entry) => entry.kind === 'restore-out').length,
      corrections: own.filter((entry) => entry.kind === 'lapse-fix').length,
      earn: (lot.earn as core.EarnRule | null) ?? null,
      ...(kind === 'overdraft' ? { overdraft: true } : {}),
    };
  });
}

export const replayDays = (rows: readonly DayRow[]): core.ReplayDay[] => rows.map((row) => ({ id: row.id, day: row.day, part: row.part, units: row.units, live: row.live, state: row.state, returnedAt: row.returnedAt === null ? null : String(row.returnedAt) }));
