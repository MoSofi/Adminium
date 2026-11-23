// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE REPLAY: which lots each day charges, worked out whole from the lots and
 * the days, so its answer depends on what is true and never on the order
 * things were entered in.
 *
 * A row holds its slot while it is `live`. It charges a lot through its
 * allocation, which is why a day a sick report displaced keeps charging until
 * HR hands it back (`returnedAt`).
 *
 * Each day, in order, takes the earliest usable lot. A `held` lot keeps its
 * old date, so it goes first, and stays spendable past it: those are the days
 * the law says cannot lapse. A `sealed` lot still serves days up to its date.
 */
import type { CivilDay } from './civil.js';
import type { DayPart } from './count.js';
import { earnedBy, type EarnRule } from './entitlement.js';

export type LotState = 'open' | 'held' | 'sealed';

export interface ReplayLot {
  id: string;
  tier?: string | null | undefined;
  from: CivilDay;
  /** The policy's expiry; empty for a lot that never expires. */
  date: CivilDay | null;
  state: LotState;
  amount: number;
  /** Units moved out to a later lot by a close. */
  carriedOut?: number | undefined;
  /** Units already handed back in a restored lot. */
  restored?: number | undefined;
  /** Units posted as lapsed. */
  lapsed?: number | undefined;
  earn?: EarnRule | null | undefined;
}

export interface ReplayDay {
  id: string;
  day: CivilDay;
  part: DayPart;
  units: number;
  live: boolean;
  state?: string | undefined;
  returnedAt?: string | null | undefined;
}

export interface Charge {
  dayId: string;
  lotId: string;
  units: number;
}

export interface ReplayLotResult {
  id: string;
  used: number;
  left: number;
}

export interface ReplayResult {
  /** Whether every day found its units. */
  ok: boolean;
  /** How many units the days could not find. */
  shortBy: number;
  charges: Charge[];
  lots: ReplayLotResult[];
}

/** Whether a row charges a lot: it holds its slot, or a report displaced it and HR has not handed it back. */
export const isCharged = (day: Pick<ReplayDay, 'live' | 'state' | 'returnedAt'>): boolean => day.live || (day.state === 'displaced' && (day.returnedAt === null || day.returnedAt === undefined));

/** Keys compare as numbers when both are, so row 10 comes after row 9. */
export function compareIds(a: string, b: string): number {
  const [x, y] = [Number(a), Number(b)];
  if (a !== '' && b !== '' && Number.isFinite(x) && Number.isFinite(y) && x !== y) return x - y;
  return a < b ? -1 : a > b ? 1 : 0;
}

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const tierRank = (tier: string | null | undefined): number => (tier === 'extra' ? 1 : 0);

/** The order lots are spent in: soonest date first (no date last), statutory before extra. */
export function compareLots(a: ReplayLot, b: ReplayLot): number {
  if (a.date !== b.date) {
    if (a.date === null) return 1;
    if (b.date === null) return -1;
    return compareText(a.date, b.date);
  }
  return tierRank(a.tier) - tierRank(b.tier) || compareIds(a.id, b.id);
}

export function compareDays(a: ReplayDay, b: ReplayDay): number {
  return compareText(a.day, b.day) || compareText(a.part, b.part) || compareIds(a.id, b.id);
}

/** What a lot can still give, beside what this replay has allocated. A sealed lot's lapse can be taken back, so it does not count against it. */
function room(lot: ReplayLot, allocated: number): number {
  const moved = (lot.carriedOut ?? 0) + (lot.restored ?? 0) + (lot.state === 'sealed' ? 0 : (lot.lapsed ?? 0));
  return lot.amount - moved - allocated;
}

function usableOn(lot: ReplayLot, day: CivilDay): boolean {
  if (day < lot.from) return false;
  return lot.date === null || day <= lot.date || lot.state === 'held';
}

export interface ReplayInput {
  lots: readonly ReplayLot[];
  days: readonly ReplayDay[];
}

/** Judge mode: a person's own request. Whatever cannot be found is refused, with the figure. */
export function replayLeave(input: ReplayInput): ReplayResult {
  const lots = [...input.lots].sort(compareLots);
  const allocated = new Map<string, number>(lots.map((lot) => [lot.id, 0]));
  const charges: Charge[] = [];
  let shortBy = 0;
  for (const day of input.days.filter(isCharged).sort(compareDays)) {
    let need = day.units;
    for (const lot of lots) {
      if (need <= 0) break;
      if (!usableOn(lot, day.day)) continue;
      const taken = allocated.get(lot.id)!;
      const earned = earnedBy(lot, day.day);
      if (earned <= taken) continue;
      const take = Math.min(need, room(lot, taken), earned - taken);
      if (take <= 0) continue;
      allocated.set(lot.id, taken + take);
      charges.push({ dayId: day.id, lotId: lot.id, units: take });
      need -= take;
    }
    shortBy += need;
  }
  return {
    ok: shortBy === 0,
    shortBy,
    charges,
    lots: lots.map((lot) => {
      const used = allocated.get(lot.id)!;
      return { id: lot.id, used, left: lot.amount - (lot.carriedOut ?? 0) - (lot.restored ?? 0) - (lot.lapsed ?? 0) - used };
    }),
  };
}
