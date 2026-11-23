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
 *
 * Two modes. `judge` refuses a person's own request when it is short. `absorb`
 * never refuses, for what nobody may refuse (a past absence HR records, a
 * calendar correction): the shortfall goes on an overdraft lot of that day's
 * year, flagged for HR.
 *
 * The replay writes nothing. What it finds about a sealed lot it answers as
 * posts, each with the key that makes it happen once: a late day takes back
 * what lapsed, and days handed back after the date come back in a new lot.
 */
import { yearOf, type CivilDay } from './civil.js';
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
  /** The lot a year's shortfall sits on. Never spent by the ordinary pass. */
  overdraft?: boolean | undefined;
  /** The leave year an overdraft lot is for. */
  year?: number | undefined;
  /** How many restored lots and lapse corrections have been posted from this lot: the next key's number. */
  restores?: number | undefined;
  corrections?: number | undefined;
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
  /** The shortfall of each year, on its overdraft lot (a new one is named `overdraft:<year>`). HR sees these. */
  overdraft: OverdraftUse[];
  /** Lapses to take back, because a late day was charged to the lot. */
  corrections: LotPost[];
  /** Days handed back after the lot's date, to post as a new lot. */
  restores: LotPost[];
}

export interface OverdraftUse {
  year: number;
  lotId: string;
  units: number;
}

export interface LotPost {
  lotId: string;
  units: number;
  postKey: string;
}

export type ReplayMode = 'judge' | 'absorb';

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
  /** `judge` when left out. */
  mode?: ReplayMode | undefined;
  /**
   * In `judge`, the days being asked for now. A shortfall that was already
   * there (an absence HR recorded) is no reason to refuse them: only what they
   * add to it is. Left out, every day is judged.
   */
  fresh?: ReadonlySet<string> | undefined;
}

/** How many units the days cannot find, with no overdraft. */
const shortfall = (lots: readonly ReplayLot[], days: readonly ReplayDay[]): number => walk(lots, days).short.reduce((sum, one) => sum + one.units, 0);

function walk(lots: readonly ReplayLot[], days: readonly ReplayDay[]): { allocated: Map<string, number>; charges: Charge[]; short: { day: ReplayDay; units: number }[] } {
  const allocated = new Map<string, number>(lots.map((lot) => [lot.id, 0]));
  const charges: Charge[] = [];
  const short: { day: ReplayDay; units: number }[] = [];
  for (const day of days.filter(isCharged).sort(compareDays)) {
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
    if (need > 0) short.push({ day, units: need });
  }
  return { allocated, charges, short };
}

/** The replay. In `judge`, a refusal is `ok: false` with `shortBy`, and nothing it answers is to be written. */
export function replayLeave(input: ReplayInput): ReplayResult {
  const mode = input.mode ?? 'judge';
  const all = [...input.lots].sort(compareLots);
  const lots = all.filter((lot) => lot.overdraft !== true);
  const { allocated, charges, short } = walk(lots, input.days);
  const total = short.reduce((sum, one) => sum + one.units, 0);
  const fresh = input.fresh;
  const already = mode === 'judge' && fresh !== undefined && total > 0 ? shortfall(lots, input.days.filter((day) => !fresh.has(day.id))) : 0;
  const shortBy = mode === 'absorb' ? 0 : Math.max(0, total - already);

  // What nobody may refuse sits on its year's overdraft lot.
  const overdraft = new Map<number, OverdraftUse>();
  if (mode === 'absorb' || (fresh !== undefined && shortBy === 0)) {
    for (const { day, units } of short) {
      const year = yearOf(day.day);
      const lotId = all.find((lot) => lot.overdraft === true && (lot.year ?? yearOf(lot.from)) === year)?.id ?? `overdraft:${String(year)}`;
      const use = overdraft.get(year) ?? { year, lotId, units: 0 };
      use.units += units;
      overdraft.set(year, use);
      charges.push({ dayId: day.id, lotId, units });
    }
  }

  const corrections: LotPost[] = [];
  const restores: LotPost[] = [];
  const lapsedNow = new Map<string, number>();
  for (const lot of lots) {
    if (lot.state !== 'sealed') continue;
    const held = lot.amount - (lot.carriedOut ?? 0) - (lot.restored ?? 0) - allocated.get(lot.id)!;
    const lapsed = Math.min(lot.lapsed ?? 0, held);
    lapsedNow.set(lot.id, lapsed);
    if (lapsed < (lot.lapsed ?? 0)) corrections.push({ lotId: lot.id, units: (lot.lapsed ?? 0) - lapsed, postKey: `lapse-fix:${lot.id}:${String(lot.corrections ?? 0)}` });
    if (held > lapsed) restores.push({ lotId: lot.id, units: held - lapsed, postKey: `restore:${lot.id}:${String(lot.restores ?? 0)}` });
  }

  return {
    ok: shortBy === 0,
    shortBy,
    charges,
    lots: lots.map((lot) => {
      const used = allocated.get(lot.id)!;
      const given = restores.find((post) => post.lotId === lot.id)?.units ?? 0;
      return { id: lot.id, used, left: lot.amount - (lot.carriedOut ?? 0) - (lot.restored ?? 0) - (lapsedNow.get(lot.id) ?? lot.lapsed ?? 0) - used - given };
    }),
    overdraft: [...overdraft.values()].sort((a, b) => a.year - b.year),
    corrections,
    restores,
  };
}

/** What must change in the stored charges for them to say what the replay said. */
export function diffCharges(stored: readonly (Charge & { id: string })[], next: readonly Charge[]): { add: Charge[]; change: { id: string; units: number }[]; remove: string[] } {
  const key = (one: Pick<Charge, 'dayId' | 'lotId'>): string => `${one.dayId}\u0000${one.lotId}`;
  const held = new Map(stored.map((one) => [key(one), one]));
  const add: Charge[] = [];
  const change: { id: string; units: number }[] = [];
  for (const one of next) {
    const was = held.get(key(one));
    if (was === undefined) add.push(one);
    else {
      if (was.units !== one.units) change.push({ id: was.id, units: one.units });
      held.delete(key(one));
    }
  }
  return { add, change, remove: [...held.values()].map((one) => one.id) };
}
