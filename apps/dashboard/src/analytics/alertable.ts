// SPDX-License-Identifier: AGPL-3.0-only
/** Which figures "Alert me" is offered on, and the one number each is watched as. */

export interface AlertFigure {
  /** The card's title. */
  title: string;
  /** The board it is on; null on the automatic Overview. */
  board: { pageId: string; title: string } | null;
  widgetId: string;
  connectionId: string;
  /** One number, as `alertableOf` made it. */
  descriptor: Record<string, unknown>;
  /** Held against the period before: "changes by %" is offered. */
  compares: boolean;
}

/**
 * The one number a card's figure is watched as, or null when it is none: a single number as it is; a line over
 * time as its last day, week or month.
 */
export function alertableOf(binding: unknown): { descriptor: Record<string, unknown>; compares: boolean } | null {
  if (typeof binding !== 'object' || binding === null) return null;
  const b = binding as Record<string, unknown>;
  if (b['kind'] !== undefined && b['kind'] !== 'table-query') return null;
  if (typeof b['connectionId'] !== 'string' || b['connectionId'] === '') return null;
  if (b['shape'] === 'single-metric' || b['shape'] === 'metric+delta') return { descriptor: b, compares: b['shape'] === 'metric+delta' };
  const bucket = b['bucket'] as { column?: unknown; unit?: unknown } | undefined;
  if (b['shape'] === 'timeseries' && typeof bucket?.column === 'string' && (bucket.unit === 'day' || bucket.unit === 'week' || bucket.unit === 'month')) {
    const { bucket: _bucket, window: _window, ...rest } = b;
    void _bucket;
    void _window;
    return { descriptor: { ...rest, shape: 'metric+delta', window: { column: bucket.column, last: 1, unit: bucket.unit, compareToPrior: true } }, compares: true };
  }
  return null;
}
