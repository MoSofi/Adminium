// SPDX-License-Identifier: MIT
/**
 * HOW LONG THE SERVER TAKES, per route pattern and hour: how many requests,
 * and the typical, slow and slowest of them. A count per band of time is all
 * that is kept, never one request.
 */
import { SPEED_ROWS_MAX, type SpeedRow } from './format.js';

export const HOUR_MS = 3_600_000;

/** The bands' upper bounds in milliseconds; the last band has none. */
export const BANDS = [5, 10, 20, 35, 50, 75, 100, 150, 200, 300, 500, 750, 1_000, 1_500, 2_000, 3_000, 5_000, 7_500, 10_000, 20_000, 60_000] as const;

interface Held {
  route: string;
  hour: number;
  requests: number;
  slowest: number;
  bands: number[];
}

/** The upper bound of the band the given share of requests ends in; never more than the slowest was. */
function atShare(held: Held, share: number): number {
  const wanted = Math.ceil(held.requests * share);
  let seen = 0;
  for (const [index, count] of held.bands.entries()) {
    seen += count;
    if (seen >= wanted) return Math.min(BANDS[index] ?? held.slowest, held.slowest);
  }
  return held.slowest;
}

export interface SpeedTotals {
  add(route: string, at: number, ms: number): void;
  /** The hours that are over (with `all`, the open one too), as rows, and forget them. */
  take(now: number, all?: boolean): SpeedRow[];
  clear(): void;
}

export function createSpeedTotals(): SpeedTotals {
  const rows = new Map<string, Held>();
  return {
    add(route, at, ms) {
      if (!Number.isFinite(ms) || ms < 0) return;
      const hour = Math.floor(at / HOUR_MS) * HOUR_MS;
      const key = `${String(hour)} ${route}`;
      let held = rows.get(key);
      if (held === undefined) {
        // Two hours may be open at once; past that a new pattern waits for the next one.
        if (rows.size >= SPEED_ROWS_MAX * 2) return;
        held = { route, hour, requests: 0, slowest: 0, bands: new Array<number>(BANDS.length + 1).fill(0) };
        rows.set(key, held);
      }
      const whole = Math.min(Math.round(ms), 86_400_000);
      const band = BANDS.findIndex((bound) => whole <= bound);
      held.requests += 1;
      held.slowest = Math.max(held.slowest, whole);
      held.bands[band === -1 ? BANDS.length : band]! += 1;
    },
    take(now, all = false) {
      const current = Math.floor(now / HOUR_MS) * HOUR_MS;
      const over = [...rows.entries()].filter(([, held]) => all || held.hour < current);
      // The busiest first, where there are more patterns than one batch holds; the rest wait for the next.
      over.sort(([, a], [, b]) => b.requests - a.requests);
      return over.slice(0, SPEED_ROWS_MAX).map(([key, held]) => {
        rows.delete(key);
        return { route: held.route, hour: held.hour, requests: held.requests, typical: atShare(held, 0.5), slow: atShare(held, 0.95), slowest: held.slowest };
      });
    },
    clear: () => {
      rows.clear();
    },
  };
}
