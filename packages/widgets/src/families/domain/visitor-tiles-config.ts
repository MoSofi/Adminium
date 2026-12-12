// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `visitor-tiles`: what strangers did over the page's period, as one card of four figures: views, visitors (an
 * estimate), forms sent and product views, each held against the period before when the page compares. Fed by a
 * `visitor-figures` binding with `figure: 'tiles'` (a `record`: `views`, `visitors`, `formsSent`, `productViews`,
 * the same four as `<name>Before`, and `leftOut`).
 *
 * Pure: schema and demo payload only, so the registry's metadata never reaches the component.
 */
import { z } from 'zod';

import { mulberry32 } from './domain-lib.js';
import { widgetSharedConfigSchema } from '../../registry/shared-config.js';

export const visitorTilesConfigSchema = widgetSharedConfigSchema.extend({});
export type VisitorTilesConfig = z.infer<typeof visitorTilesConfigSchema>;

/** The four figures, in the order the card draws them. */
export const VISITOR_TILES = ['views', 'visitors', 'formsSent', 'productViews'] as const;
export type VisitorTile = (typeof VISITOR_TILES)[number];

export interface VisitorTilesRow {
  views: number | null;
  visitors: number | null;
  formsSent: number | null;
  productViews: number | null;
  viewsBefore: number | null;
  visitorsBefore: number | null;
  formsSentBefore: number | null;
  productViewsBefore: number | null;
  leftOut: number | null;
}

/** A week of a small shop's visits, held against the week before. */
export function visitorTilesDemoData(seed: number): { row: VisitorTilesRow } {
  const random = mulberry32(seed || 1);
  const views = Math.round(2_000 + random() * 3_000);
  const visitors = Math.round(views * (0.28 + random() * 0.08));
  const formsSent = Math.round(10 + random() * 30);
  const productViews = Math.round(views * (0.3 + random() * 0.2));
  const back = (value: number) => Math.round(value * (0.82 + random() * 0.14));
  return {
    row: {
      views,
      visitors,
      formsSent,
      productViews,
      viewsBefore: back(views),
      visitorsBefore: back(visitors),
      formsSentBefore: back(formsSent),
      productViewsBefore: back(productViews),
      leftOut: 0,
    },
  };
}
