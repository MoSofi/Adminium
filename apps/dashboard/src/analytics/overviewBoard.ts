// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the Overview reads off a board's figures, pure: which follow the place's period, which keep their own window
 * (and so wear a chip), and the visitor card the Overview adds for who may see visitors.
 */
import type { PageEnvelope } from '@adminium/engine/config';

import { COMPARE_PARAM, PERIOD_PARAM } from '../pages/placePeriod.js';

export const VISITOR_TILES_WIDGET = 'visitor-tiles';
export const VISITOR_TILES_INSTANCE = 'visitors';

export interface LayoutItem {
  i: string;
  widget: string;
  x: number;
  y: number;
  w: number;
  h: number;
  config: Record<string, unknown>;
}

interface Binding {
  kind?: string;
  bucket?: unknown;
  window?: { last?: number; unit?: string; param?: string };
  visitors?: { param?: string; period?: string };
}

/** How a figure is counted against the place's period. */
export type FigureWindow =
  | { kind: 'follows' }
  | { kind: 'fixed'; last: number; unit: string }
  | { kind: 'all-time' }
  /** Not a figure (a note, a link): counted in neither number. */
  | { kind: 'none' };

export function figureWindowOf(item: Pick<LayoutItem, 'config'>): FigureWindow {
  const binding = item.config['binding'] as Binding | undefined;
  if (typeof binding !== 'object' || binding === null) return { kind: 'none' };
  if (binding.kind === 'visitor-figures') {
    return binding.visitors?.param !== undefined ? { kind: 'follows' } : { kind: 'fixed', last: 30, unit: 'day' };
  }
  if (binding.kind !== undefined && binding.kind !== 'table-query') return { kind: 'none' };
  const window = binding.window;
  if (window === undefined) return { kind: 'all-time' };
  if (window.param !== undefined) return { kind: 'follows' };
  return { kind: 'fixed', last: window.last ?? 1, unit: window.unit ?? 'day' };
}

/** "Applies to n of m figures": n follow the period, m are figures at all. */
export function appliesOf(items: readonly Pick<LayoutItem, 'config'>[]): { n: number; m: number } {
  let n = 0;
  let m = 0;
  for (const item of items) {
    const window = figureWindowOf(item);
    if (window.kind === 'none') continue;
    m += 1;
    if (window.kind === 'follows') n += 1;
  }
  return { n, m };
}

export function layoutOf(page: PageEnvelope): LayoutItem[] {
  const layout = (page.config as { layout?: { items?: LayoutItem[] } } | undefined)?.layout;
  return Array.isArray(layout?.items) ? layout.items : [];
}

/** The board with its layout's items replaced. */
export function withItems(page: PageEnvelope, items: LayoutItem[]): PageEnvelope {
  const config = (page.config ?? {}) as Record<string, unknown>;
  const layout = (config['layout'] ?? { version: 1 }) as Record<string, unknown>;
  return { ...page, config: { ...config, layout: { ...layout, items } } } as PageEnvelope;
}

/**
 * The visitor card, the four tiles as one figure that follows the place's period, under the board's figures. A board
 * that has one already keeps it where it is.
 */
export function withVisitorTiles(items: LayoutItem[], card: { connectionId: string; title: string; subtitle: string }): LayoutItem[] {
  if (items.some((item) => item.widget === VISITOR_TILES_WIDGET)) return items;
  const y = items.reduce((low, item) => Math.max(low, item.y + item.h), 0);
  return [
    ...items,
    {
      i: VISITOR_TILES_INSTANCE,
      widget: VISITOR_TILES_WIDGET,
      x: 0,
      y,
      w: 12,
      h: 3,
      config: {
        title: card.title,
        subtitle: card.subtitle,
        binding: {
          v: 2,
          kind: 'visitor-figures',
          connectionId: card.connectionId,
          source: { name: 'visitors' },
          shape: 'record',
          visitors: { figure: 'tiles', param: PERIOD_PARAM, compareParam: COMPARE_PARAM },
        },
      },
    },
  ];
}

/** A board read by someone who may not see visitors: its visitor cards are left out rather than refused. */
export function withoutVisitorFigures(items: LayoutItem[]): LayoutItem[] {
  return items.filter((item) => (item.config['binding'] as Binding | undefined)?.kind !== 'visitor-figures');
}
