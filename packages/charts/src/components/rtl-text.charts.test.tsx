// SPDX-License-Identifier: AGPL-3.0-only
// @vitest-environment happy-dom
/**
 * Text direction under rtl. The charts mirror their geometry themselves and
 * pick PHYSICAL text anchors ('end' = the right edge on x); SVG reads start/end
 * against the text's `direction`, which a `dir="rtl"` page passes down, so
 * without a pinned direction every flipped anchor flipped again and the labels
 * drew off the card. Each case renders a chart inside a `dir="rtl"` element
 * (as the app does) and checks that, under rtl, its start/end-anchored texts
 * pin `direction: ltr` with their own bidi paragraph, and that the LTR markup
 * carries neither attribute (it is unchanged).
 */
import { cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { demoBullet, demoRanking } from '../demo/barsRanking.js';
import type { ChartDir } from '../hooks/useRtl.js';
import { BulletChart } from './BulletChart.js';
import { ChoroplethGridChart } from './ChoroplethGridChart.js';
import { Funnel } from './Funnel.js';
import { HeatCalendarChart } from './HeatCalendarChart.js';
import { HeatMonthChart } from './HeatMonthChart.js';
import { LineAreaChart } from './LineAreaChart.js';
import { MultiLineChart } from './MultiLineChart.js';
import { RankingBars } from './RankingBars.js';
import { RidgelineChart } from './RidgelineChart.js';
import { SankeyChart } from './SankeyChart.js';
import { TimelineLanesChart } from './TimelineLanesChart.js';
import { Treemap } from './Treemap.js';
import { WordCloud } from './WordCloud.js';

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function texts(chart: ReactElement, dir: ChartDir): SVGTextElement[] {
  const { container } = render(<div dir={dir}>{chart}</div>);
  return [...container.querySelectorAll('text')].filter((t) => (t.textContent ?? '').trim() !== '');
}

function anchored(list: readonly SVGTextElement[]): SVGTextElement[] {
  return list.filter((t) => t.getAttribute('text-anchor') !== 'middle');
}

/** Every start/end-anchored text pins ltr under rtl; LTR markup has neither attribute. */
function expectPinnedOnlyUnderRtl(make: (dir: ChartDir) => ReactElement): void {
  const ltr = texts(make('ltr'), 'ltr');
  expect(ltr.length).toBeGreaterThan(0);
  for (const t of ltr) {
    expect(t.hasAttribute('direction')).toBe(false);
    expect(t.hasAttribute('unicode-bidi')).toBe(false);
  }
  cleanup();
  const rtl = anchored(texts(make('rtl'), 'rtl'));
  expect(rtl.length).toBeGreaterThan(0);
  for (const t of rtl) {
    expect(t.getAttribute('direction')).toBe('ltr');
    expect(t.getAttribute('unicode-bidi')).toBe('plaintext');
  }
}

describe('RankingBars under rtl', () => {
  const data = demoRanking(7);
  const chart = (dir: ChartDir) => <RankingBars data={data} labels={{ label: 'Top regions' }} dir={dir} />;

  it('pins its labels and values to physical anchors only under rtl', () => {
    expectPinnedOnlyUnderRtl(chart);
  });

  it('draws the label on the right edge and the value on the left under rtl, as before under ltr', () => {
    // 600 wide surface, 2px side padding: the plot spans 0..596.
    const [ltrLabel, ltrValue] = texts(chart('ltr'), 'ltr');
    expect([ltrLabel?.getAttribute('x'), ltrLabel?.getAttribute('text-anchor')]).toEqual(['0', 'start']);
    expect([ltrValue?.getAttribute('x'), ltrValue?.getAttribute('text-anchor')]).toEqual(['596', 'end']);
    cleanup();
    const [rtlLabel, rtlValue] = texts(chart('rtl'), 'rtl');
    expect([rtlLabel?.getAttribute('x'), rtlLabel?.getAttribute('text-anchor')]).toEqual(['596', 'end']);
    expect([rtlValue?.getAttribute('x'), rtlValue?.getAttribute('text-anchor')]).toEqual(['0', 'start']);
  });
});

describe('BulletChart under rtl', () => {
  it('pins its labels and values to physical anchors only under rtl', () => {
    const data = demoBullet(5);
    expectPinnedOnlyUnderRtl((dir) => <BulletChart data={data} labels={{ label: 'Goals' }} dir={dir} />);
  });
});

describe('RidgelineChart under rtl', () => {
  it('pins its group labels to physical anchors only under rtl', () => {
    const groups = [
      { label: 'North', density: [0, 2, 5, 3, 1] },
      { label: 'South', density: [1, 4, 2, 2, 0] },
    ];
    expectPinnedOnlyUnderRtl((dir) => <RidgelineChart groups={groups} labels={{ label: 'Spread' }} dir={dir} />);
  });
});

describe('Funnel under rtl', () => {
  it('pins its stage labels and values to physical anchors only under rtl', () => {
    const data = [
      { label: 'Visited', value: 1200 },
      { label: 'Signed up', value: 420 },
      { label: 'Paid', value: 96 },
    ];
    expectPinnedOnlyUnderRtl((dir) => <Funnel data={data} labels={{ label: 'Conversion' }} dir={dir} />);
  });
});

describe('Treemap under rtl', () => {
  it('pins its tile labels and values to physical anchors only under rtl', () => {
    const data = [
      { label: 'Design', value: 40 },
      { label: 'Workshop', value: 30 },
      { label: 'Operations', value: 20 },
    ];
    expectPinnedOnlyUnderRtl((dir) => <Treemap data={data} labels={{ label: 'Teams' }} dir={dir} />);
  });
});

describe('WordCloud under rtl', () => {
  it('pins its terms to physical anchors only under rtl', () => {
    const data = [
      { term: 'leave', weight: 9 },
      { term: 'payroll', weight: 6 },
      { term: 'onboarding', weight: 4 },
      { term: 'policy', weight: 2 },
    ];
    expectPinnedOnlyUnderRtl((dir) => <WordCloud data={data} labels={{ label: 'Topics' }} dir={dir} />);
  });
});

describe('SankeyChart under rtl', () => {
  it('pins its node labels to physical anchors only under rtl', () => {
    const nodes = [
      { id: 'a', label: 'Applied' },
      { id: 'b', label: 'Interviewed' },
      { id: 'c', label: 'Hired' },
    ];
    const links = [
      { from: 'a', to: 'b', weight: 30 },
      { from: 'b', to: 'c', weight: 8 },
    ];
    expectPinnedOnlyUnderRtl((dir) => <SankeyChart nodes={nodes} links={links} labels={{ label: 'Hiring' }} dir={dir} />);
  });
});

describe('TimelineLanesChart under rtl', () => {
  it('keeps its lane labels, pills and axis left to right (an LTR island) only under rtl', () => {
    const lanes = ['Hiring', 'Onboarding'];
    const events = [
      { lane: 'Hiring', position: 0.2, label: 'Offer' },
      { lane: 'Onboarding', position: 0.7, label: 'Day one' },
    ];
    expectPinnedOnlyUnderRtl((dir) => (
      <TimelineLanesChart
        lanes={lanes}
        events={events}
        axisLabels={['Jan', 'Feb', 'Mar']}
        labels={{ label: 'Plan' }}
        dir={dir}
      />
    ));
  });
});

describe('LineAreaChart under rtl', () => {
  it('pins the first and last time labels to physical anchors only under rtl', () => {
    const data = [0, 1, 2, 3, 4].map((i) => ({ x: new Date(Date.UTC(2026, 10, 2 + i)), y: 10 + i * 3 }));
    const chart = (dir: ChartDir) => <LineAreaChart data={data} labels={{ label: 'Signups' }} dir={dir} />;
    const timeLabels = (list: SVGTextElement[]) =>
      list.filter((t) => t.getAttribute('class') === 'adm-chart-axis-label');
    const ltr = texts(chart('ltr'), 'ltr');
    expect(ltr.some((t) => t.hasAttribute('direction') || t.hasAttribute('unicode-bidi'))).toBe(false);
    expect(timeLabels(ltr).map((t) => t.getAttribute('text-anchor'))).toEqual(['start', 'end']);
    cleanup();
    const rtl = timeLabels(texts(chart('rtl'), 'rtl'));
    expect(rtl).toHaveLength(2);
    for (const t of rtl) {
      expect(t.getAttribute('direction')).toBe('ltr');
      expect(t.getAttribute('unicode-bidi')).toBe('plaintext');
    }
  });
});

describe('MultiLineChart under rtl', () => {
  it('pins the first and last time labels to physical anchors only under rtl', () => {
    const points = (k: number) =>
      [0, 1, 2, 3].map((i) => ({ x: new Date(Date.UTC(2026, 10, 2 + i)), y: k + i * 2 }));
    const series = [
      { key: 'a', label: 'Design', points: points(4) },
      { key: 'b', label: 'Workshop', points: points(9) },
    ];
    const chart = (dir: ChartDir) => <MultiLineChart series={series} labels={{ label: 'Teams' }} dir={dir} />;
    const timeLabels = (list: SVGTextElement[]) =>
      list.filter((t) => t.getAttribute('class') === 'adm-chart-axis-label');
    const ltr = texts(chart('ltr'), 'ltr');
    expect(ltr.some((t) => t.hasAttribute('direction') || t.hasAttribute('unicode-bidi'))).toBe(false);
    expect(timeLabels(ltr).map((t) => t.getAttribute('text-anchor'))).toEqual(['start', 'end']);
    cleanup();
    const rtl = timeLabels(texts(chart('rtl'), 'rtl'));
    expect(rtl).toHaveLength(2);
    for (const t of rtl) {
      expect(t.getAttribute('direction')).toBe('ltr');
      expect(t.getAttribute('unicode-bidi')).toBe('plaintext');
    }
  });
});

describe('HeatCalendarChart under rtl', () => {
  it('pins its weekday, month and legend labels to physical anchors only under rtl', () => {
    const points = Array.from({ length: 60 }, (_, i) => ({
      t: new Date(Date.UTC(2026, 8, 1 + i)),
      v: (i * 7) % 11,
    }));
    expectPinnedOnlyUnderRtl((dir) => <HeatCalendarChart points={points} labels={{ label: 'Activity' }} dir={dir} />);
  });
});

describe('HeatMonthChart under rtl', () => {
  it('pins its day numbers to physical anchors only under rtl', () => {
    const points = Array.from({ length: 30 }, (_, i) => ({ t: new Date(Date.UTC(2026, 10, 1 + i)), v: i % 5 }));
    expectPinnedOnlyUnderRtl((dir) => (
      <HeatMonthChart year={2026} month={10} points={points} labels={{ label: 'November' }} dir={dir} />
    ));
  });
});

describe('ChoroplethGridChart under rtl', () => {
  it('pins its legend captions to physical anchors only under rtl', () => {
    const points = [
      { code: 'DE', name: 'Germany', values: { people: 34 } },
      { code: 'GB', name: 'United Kingdom', values: { people: 10 } },
      { code: 'EG', name: 'Egypt', values: { people: 4 } },
    ];
    expectPinnedOnlyUnderRtl((dir) => (
      <ChoroplethGridChart points={points} metric="people" labels={{ label: 'Where people are' }} dir={dir} />
    ));
  });
});
