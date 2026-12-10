// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the tab on show tells the place of its figures: how many follow the period, for the "Applies to n of m" note.
 */
import { createContext, useContext } from 'react';

import type { FiguresApplied } from './PeriodControl.js';

export interface PlaceFigures {
  setApplies: (applies: FiguresApplied | null) => void;
}

export const PlaceFiguresContext = createContext<PlaceFigures | null>(null);

/** A tab's board tells the place how many of its figures follow the period; null outside the place. */
export function usePlaceFigures(): PlaceFigures | null {
  return useContext(PlaceFiguresContext);
}
