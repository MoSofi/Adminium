// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A SITE'S PAGE READS, AND READING IT: every data element the page
 * draws (its own, and its header's and footer's) asks the site door for its
 * rows once the document is in: a list (`rows`, and a price list's entry), a
 * column's groups or an enum's stages (`groups`, `board`, read in that
 * column's order and drawn grouped by the renderer; a price list with a
 * group is read so too, its groups in the order the app lists them), and
 * one row by the id
 * at the end of the address (`row`). What the door refuses or does not have
 * is drawn as nothing; one failed read never stops the others.
 *
 * A row's id is its `id` column when the entry selects one, else its place
 * on the page (a link to its own page then has nothing to name).
 */
import { nodesOf, type SiteDocument } from '@adminium/site';
import type { SiteRow } from '@adminium/site/render';

import { fetchGrouped, fetchRow, fetchRows, type DoorRow } from './api.js';

export type SiteNeed =
  | { key: string; kind: 'rows'; entry: string; limit?: number; order?: string }
  | { key: string; kind: 'groups' | 'board'; entry: string; by: string; order?: string }
  | { key: string; kind: 'row'; entry: string };

/** The key a price list's rows are kept under: the renderer asks for them by entry, group and order. */
export const priceListKey = (asked: { entry: string; by?: string | undefined; order?: string | undefined }): string => `price-list:${asked.entry}:${asked.by ?? ''}:${asked.order ?? ''}`;

/** What one page of the site reads, each once. */
export function needsOf(document: SiteDocument, page: string): SiteNeed[] {
  const needs = new Map<string, SiteNeed>();
  for (const { node, home } of nodesOf(document)) {
    if ('page' in home && home.page !== page) continue;
    switch (node.kind) {
      case 'rows':
        needs.set(node.id, { key: node.id, kind: 'rows', entry: node.entry, ...(node.limit === undefined ? {} : { limit: node.limit }) });
        break;
      case 'groups':
      case 'board':
        needs.set(node.id, { key: node.id, kind: node.kind, entry: node.entry, by: node.by });
        break;
      case 'row':
        needs.set(node.id, { key: node.id, kind: 'row', entry: node.entry });
        break;
      case 'part': {
        const { entry, group, order } = node.settings;
        if (node.part !== 'price-list' || typeof entry !== 'string' || entry === '') break;
        // Grouped, the groups come in the order the app lists the column's values; in each, by the part's own order.
        const asked = { entry, ...(typeof group === 'string' ? { by: group } : {}), ...(typeof order === 'string' ? { order } : {}) };
        const key = priceListKey(asked);
        needs.set(key, asked.by === undefined ? { key, kind: 'rows', entry, ...(asked.order === undefined ? {} : { order: asked.order }) } : { key, kind: 'groups', entry, by: asked.by, ...(asked.order === undefined ? {} : { order: asked.order }) });
        break;
      }
      default:
        break;
    }
  }
  return [...needs.values()];
}

/** A door row as the renderer draws it. */
export function siteRowOf(row: DoorRow, place: number): SiteRow {
  const id = row['id'];
  return { id: typeof id === 'string' || typeof id === 'number' || typeof id === 'bigint' ? String(id) : `#${String(place)}`, values: row };
}

export type SiteData = ReadonlyMap<string, SiteRow[] | SiteRow | null>;

/** Reads every need of a page; `row` is the id the address ends with, when it is a row's page. */
export async function readNeeds(app: string, needs: readonly SiteNeed[], row: string | null): Promise<SiteData> {
  const read = async (need: SiteNeed): Promise<[string, SiteRow[] | SiteRow | null]> => {
    try {
      if (need.kind === 'row') {
        const one = row === null ? null : await fetchRow(app, need.entry, row);
        return [need.key, one === null ? null : siteRowOf(one, 0)];
      }
      const rows = need.kind === 'rows' ? await fetchRows(app, need.entry, need.limit, need.order) : await fetchGrouped(app, need.kind, need.entry, need.by, need.order);
      return [need.key, rows === null ? null : rows.map(siteRowOf)];
    } catch {
      return [need.key, null];
    }
  };
  return new Map(await Promise.all(needs.map(read)));
}
