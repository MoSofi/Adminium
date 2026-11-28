// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Chart direction context. Wave B widget wrappers bridge the i18n `dir` into
 * this context (or pass `dir` straight to a chart); inside the charts package
 * the policy is applied per scale: categorical x mirrors, time x never does.
 */
import { createContext, useContext } from 'react';

export type ChartDir = 'ltr' | 'rtl';

export const ChartDirectionContext = createContext<ChartDir>('ltr');

/** Resolved direction: explicit prop wins, then the nearest provider ('ltr' default). */
export function useChartDir(override?: ChartDir): ChartDir {
  const inherited = useContext(ChartDirectionContext);
  return override ?? inherited;
}

/** Convenience boolean used by geometry callers. */
export function useRtl(override?: ChartDir): boolean {
  return useChartDir(override) === 'rtl';
}

const PHYSICAL_TEXT = { direction: 'ltr', unicodeBidi: 'plaintext' } as const;
const NO_TEXT_PROPS = {} as const;

/**
 * Props for a chart's start/end-anchored `<text>`. The charts mirror their own
 * geometry under rtl and pick a PHYSICAL `text-anchor` ('end' = the text's
 * right edge sits on x), but SVG reads start/end against the text's
 * `direction`, which a `dir="rtl"` page passes down: the anchor flipped twice
 * and the label drew off the card. Under rtl the text pins `direction: ltr`,
 * so the anchor means what the chart meant (on an rtl page and in a story that
 * mirrors by context alone), and is its own bidi paragraph
 * (`unicode-bidi: plaintext`), so Arabic still reads, and truncates, right to
 * left. Empty under ltr: the LTR markup is unchanged.
 */
export function physicalTextProps(rtl: boolean): { direction?: 'ltr'; unicodeBidi?: 'plaintext' } {
  return rtl ? PHYSICAL_TEXT : NO_TEXT_PROPS;
}
