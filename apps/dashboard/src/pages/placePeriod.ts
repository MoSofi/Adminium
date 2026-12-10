// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The period a board is read for when a place around it owns the period control (the Analytics place): its figures
 * that follow a page's period (`window.param: 'period'`, `window.compareParam: 'compare'`) read these two params.
 *
 * Outside such a place there is none, and a page reads as it always has.
 */
import { createContext, useContext } from 'react';

export interface PlacePeriod {
  /** `today`, `7d`, `30d`, `month`, `last-month` or `YYYY-MM-DD..YYYY-MM-DD`. */
  period: string;
  compare: 'prior' | 'year' | 'none';
}

/** The params' names a board's figures follow. */
export const PERIOD_PARAM = 'period';
export const COMPARE_PARAM = 'compare';

export const PlacePeriodContext = createContext<PlacePeriod | null>(null);

export function usePlacePeriod(): PlacePeriod | null {
  return useContext(PlacePeriodContext);
}
