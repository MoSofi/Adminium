// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CANVAS'S ROWS: what a data element shows while the site is edited.
 *
 * Read through the staff path the host gives (the session's own reads of its
 * tables), never through the site door; a table with no rows yet, or no
 * reader at all, shows sample rows made from the columns the element draws,
 * so the layout can still be seen.
 */
import { useEffect, useRef, useState } from 'react';
import { childrenOf, type SiteElement, type SiteElementOf, type SiteNode } from '@adminium/site';
import type { SiteRow, SiteSlots } from '@adminium/site/render';

/** The host's staff read: up to `limit` rows of an entry. */
export type ReadRows = (entry: string, limit: number) => Promise<SiteRow[]>;

/** How many rows the canvas reads, and how many samples it makes. */
export const CANVAS_ROWS = 12;
const SAMPLES = 3;

type DataElement = SiteElementOf<'rows'> | SiteElementOf<'groups'> | SiteElementOf<'board'> | { kind: 'price-list'; entry: string };

/** Sample rows for the columns an element's children draw. */
export function sampleRows(element: { children?: SiteElement[] }, count = SAMPLES): SiteRow[] {
  const columns = new Map<string, string>();
  const walk = (node: SiteNode) => {
    if (node.kind === 'field') columns.set(node.column, node.as ?? 'text');
    for (const kid of childrenOf(node) ?? []) walk(kid);
  };
  for (const kid of element.children ?? []) walk(kid);
  return Array.from({ length: count }, (_, i) => {
    const values: Record<string, unknown> = {};
    for (const [column, as] of columns) {
      values[column] = as === 'number' ? 12 + i : as === 'money' ? 9.5 + i : as === 'date' ? `2026-01-${String(10 + i)}` : as === 'picture' ? null : `${column.replace(/_/g, ' ')} ${String(i + 1)}`;
    }
    return { id: `sample-${String(i + 1)}`, values };
  });
}

/** The `rows` and `row` slots for the canvas, read once per entry. */
export function useCanvasRows(read: ReadRows | undefined): Pick<SiteSlots, 'rows' | 'row'> {
  const [read_, setRead] = useState<ReadonlyMap<string, SiteRow[] | 'loading'>>(new Map());
  const wanted = useRef(new Set<string>());
  useEffect(() => {
    if (read === undefined) return;
    const missing = [...wanted.current].filter((entry) => !read_.has(entry));
    if (missing.length === 0) return;
    setRead((now) => new Map([...now, ...missing.map((entry) => [entry, 'loading'] as const)]));
    for (const entry of missing) {
      read(entry, CANVAS_ROWS).then(
        (rows) => setRead((now) => new Map([...now, [entry, rows]])),
        // A read that fails shows samples: the canvas is for the layout.
        () => setRead((now) => new Map([...now, [entry, []]])),
      );
    }
  });
  const rowsOf = (element: DataElement): SiteRow[] | null => {
    const samples = sampleRows('children' in element ? element : {});
    if (read === undefined) return samples;
    const got = read_.get(element.entry);
    if (got === undefined) {
      wanted.current.add(element.entry);
      return null;
    }
    if (got === 'loading') return null;
    return got.length === 0 ? samples : got;
  };
  return {
    rows: rowsOf,
    row: (element) => rowsOf({ ...element, kind: 'rows' } as SiteElementOf<'rows'>)?.[0] ?? null,
  };
}
