// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Visitors tab's charts, drawn as its comp draws them: a little line in a
 * tile, and a line chart of days with a dashed line for an estimate. Colours
 * are the theme's: the first series is the accent, the second the tab's own
 * warm series colour (`--visitors-s2`, set on the tab's root for light and
 * dark).
 *
 * In a right-to-left language the time axis runs right to left: the first
 * day is drawn on the right and the numbers stand on the right-hand side.
 * Each chart has a table of the same days beside it for a screen reader
 * (and, for the large chart, a "Show as table" button for anyone).
 */
import type { ReactNode } from 'react';

import { formatCount, formatDay } from './format.js';

export type Tone = 'accent' | 'second';

const STROKE: Record<Tone, string> = { accent: 'var(--accent)', second: 'var(--visitors-s2)' };

export interface Series {
  label: string;
  /** One value per day; null where the day was not counted. */
  values: readonly (number | null)[];
  tone: Tone;
  dashed?: boolean;
}

function path(points: readonly ({ x: number; y: number } | null)[]): string {
  let out = '';
  let open = false;
  for (const point of points) {
    if (point === null) {
      open = false;
      continue;
    }
    out += `${open ? ' L' : out === '' ? 'M' : ' M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    open = true;
  }
  return out;
}

/** A tile's little line: the days, left to right (right to left in RTL), filled faintly under it. */
export function Sparkline({ values, tone, rtl }: { values: readonly number[]; tone: Tone; rtl: boolean }): ReactNode {
  if (values.length < 2) return null;
  const most = Math.max(1, ...values);
  const step = 116 / (values.length - 1);
  const points = values.map((value, i) => ({ x: rtl ? 118 - i * step : 2 + i * step, y: 26 - (value / most) * 22 }));
  const line = path(points);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return (
    <svg viewBox="0 0 120 28" aria-hidden="true" className="mt-1.5 block h-7 w-full" data-testid="visitors-spark">
      <path d={`${line} L${last.x.toFixed(1)},28 L${first.x.toFixed(1)},28 Z`} fill={STROKE[tone]} fillOpacity={0.1} />
      <path d={line} fill="none" stroke={STROKE[tone]} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Round steps for the value axis: four lines, the top one at or above the most. */
function ticks(most: number): number[] {
  if (most <= 0) return [0, 1, 2, 3];
  const raw = most / 3;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 3, 5, 10].map((one) => one * power).find((one) => one >= raw) ?? 10 * power;
  return [0, step, 2 * step, 3 * step];
}

/** Which days carry a label on the time axis: the first and last, and on a wide chart every seventh between. */
function labelled(count: number, wide: boolean): number[] {
  if (count === 0) return [];
  if (!wide || count <= 2) return count === 1 ? [0] : [0, count - 1];
  const out: number[] = [];
  for (let i = 0; i < count - 3; i += 7) out.push(i);
  out.push(count - 1);
  return out;
}

export interface LineChartProps {
  days: readonly string[];
  series: readonly Series[];
  locale: string;
  rtl: boolean;
  /** The chart as one sentence, for a screen reader. */
  label: string;
  /** The drawing's width and height in its own units (the comp's 1130 × 230 wide, 350 × 190 on a phone). */
  width: number;
  height: number;
  /** Numbers on the value axis. */
  axis?: boolean;
  className?: string;
}

/** A line chart of days. */
export function LineChart({ days, series, locale, rtl, label, width, height, axis = true, className }: LineChartProps): ReactNode {
  const left = rtl ? 10 : 44;
  const right = rtl ? width - 44 : width - 10;
  const top = 10;
  const bottom = height - 26;
  const most = Math.max(0, ...series.flatMap((one) => one.values.map((value) => value ?? 0)));
  const scale = ticks(most);
  const ceiling = scale[3]!;
  const step = days.length > 1 ? (right - left) / (days.length - 1) : 0;
  const xOf = (i: number): number => (rtl ? right - i * step : left + i * step);
  const yOf = (value: number): number => bottom - (value / ceiling) * (bottom - top);
  const axisX = rtl ? width - 36 : 36;
  const wide = width > 600;
  return (
    <svg viewBox={`0 0 ${String(width)} ${String(height)}`} role="img" aria-label={label} className={className ?? 'block h-auto w-full'} data-testid="visitors-chart">
      {scale.map((value) => (
        <g key={value}>
          <line x1={left} y1={yOf(value)} x2={right} y2={yOf(value)} stroke="var(--border)" strokeWidth={1} />
          {axis ? (
            <text x={axisX} y={yOf(value) + 4} textAnchor={rtl ? 'start' : 'end'} fontSize={10.5} fill="var(--fg-subtle)" className="font-mono">
              {formatCount(locale, value)}
            </text>
          ) : null}
        </g>
      ))}
      {series.map((one, index) => {
        const points = one.values.map((value, i) => (value === null ? null : { x: xOf(i), y: yOf(value) }));
        const line = path(points);
        const drawn = points.filter((point): point is { x: number; y: number } => point !== null);
        const fill = index === 0 && !one.dashed && drawn.length > 1 ? `${line} L${drawn[drawn.length - 1]!.x.toFixed(1)},${String(bottom)} L${drawn[0]!.x.toFixed(1)},${String(bottom)} Z` : null;
        return (
          <g key={one.label}>
            {fill === null ? null : <path d={fill} fill={STROKE[one.tone]} fillOpacity={0.1} />}
            <path d={line} fill="none" stroke={STROKE[one.tone]} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={one.dashed === true ? '5 4' : undefined} />
          </g>
        );
      })}
      {labelled(days.length, wide).map((i, at, all) => {
        const first = at === 0;
        const last = at === all.length - 1 && all.length > 1;
        const anchor = first ? (rtl ? 'end' : 'start') : last ? (rtl ? 'start' : 'end') : 'middle';
        return (
          <text key={days[i]} x={xOf(i)} y={height - 7} textAnchor={anchor} fontSize={10.5} fill="var(--fg-subtle)" className="font-mono">
            {formatDay(locale, days[i]!)}
          </text>
        );
      })}
    </svg>
  );
}

/** The days of a chart as a table: one row a day, one column a series. */
export function ChartTable({ days, series, locale, dayLabel, caption, className }: { days: readonly string[]; series: readonly Series[]; locale: string; dayLabel: string; caption: string; className?: string }): ReactNode {
  return (
    <table className={className ?? 'w-full border-collapse text-[12.5px]'} data-testid="visitors-chart-table">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className="border-b border-border px-2 py-1.5 text-start font-mono text-[10.5px] font-bold text-fg-subtle">
            {dayLabel}
          </th>
          {series.map((one) => (
            <th key={one.label} scope="col" className="border-b border-border px-2 py-1.5 text-end font-mono text-[10.5px] font-bold text-fg-subtle">
              {one.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {days.map((day, i) => (
          <tr key={day}>
            <th scope="row" className="border-b border-border px-2 py-1.5 text-start font-normal">
              {formatDay(locale, day)}
            </th>
            {series.map((one) => (
              <td key={one.label} className="border-b border-border px-2 py-1.5 text-end font-mono tabular-nums">
                {one.values[i] === null || one.values[i] === undefined ? '–' : formatCount(locale, one.values[i]!)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
