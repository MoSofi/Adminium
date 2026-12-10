// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `visitor-tiles`: four figures of what strangers did over the page's period, in one card. Views, visitors,
 * forms sent and product views, each with its change against the period held against when the page compares.
 *
 * - Visitors is an estimate: it reads "About 1,240", and its ⓘ says why (counted once a day, without a cookie).
 *   With no day estimated yet it shows a dash, never a zero.
 * - Nobody has come yet (every figure nothing): each tile says so in words, never four zeros.
 * - Forms sent are few: their change is a count ("+5"), the others' a share ("+12%").
 * - Product views of rows the reader reads only some of are left out, and the card says so once.
 *
 * Renders only the loaded state; skeleton, empty and error are the frame's.
 */
import { DeltaPill, IconButton, MonoText, Popover, PopoverContent, PopoverTrigger } from '@adminium/ui';
import { Info } from 'lucide-react';

import { computeDelta, formatMetricValue, formatOptionsOf } from '../../lib/format.js';
import { useMaybeI18n, useMaybeT } from '../../lib/i18n.js';
import type { WidgetProps } from '../../registry/types.js';
import { VISITOR_TILES, type VisitorTile, type VisitorTilesConfig, type VisitorTilesRow } from './visitor-tiles-config.js';

export { visitorTilesConfigSchema, visitorTilesDemoData } from './visitor-tiles-config.js';
export type { VisitorTilesConfig } from './visitor-tiles-config.js';

const numberAt = (row: Record<string, unknown>, key: string): number | null => {
  const raw = row[key];
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))) return Number(raw);
  return null;
};

/** The card's row, read leniently: the server's `record` envelope, or the row itself. */
export function visitorTilesRowOf(data: unknown): VisitorTilesRow | null {
  if (typeof data !== 'object' || data === null) return null;
  const envelope = data as Record<string, unknown>;
  const row = 'row' in envelope ? envelope['row'] : envelope;
  if (typeof row !== 'object' || row === null) return null;
  const read = row as Record<string, unknown>;
  return {
    views: numberAt(read, 'views'),
    visitors: numberAt(read, 'visitors'),
    formsSent: numberAt(read, 'formsSent'),
    productViews: numberAt(read, 'productViews'),
    viewsBefore: numberAt(read, 'viewsBefore'),
    visitorsBefore: numberAt(read, 'visitorsBefore'),
    formsSentBefore: numberAt(read, 'formsSentBefore'),
    productViewsBefore: numberAt(read, 'productViewsBefore'),
    leftOut: numberAt(read, 'leftOut'),
  };
}

/** Nobody has come yet: no view, no form, no product looked at. */
export function noVisitsYet(row: VisitorTilesRow): boolean {
  return [row.views, row.visitors, row.formsSent, row.productViews].every((value) => value === null || value === 0);
}

export function VisitorTilesWidget({ config, data }: WidgetProps<VisitorTilesConfig>) {
  const t = useMaybeT();
  const locale = useMaybeI18n()?.locale?.replace(/_/g, '-');
  const row = visitorTilesRowOf(data);
  if (row === null) {
    return <p className="px-[var(--widget-pad)] pb-[var(--widget-pad)] text-body-sm text-fg-muted">Unexpected data shape.</p>;
  }
  const options = { ...(locale === undefined ? {} : { locale }), ...formatOptionsOf(config) };
  const none = noVisitsYet(row);
  const labels: Record<VisitorTile, string> = {
    views: t('ui:widgets.domain.visitorTiles.views', 'Views'),
    visitors: t('ui:widgets.domain.visitorTiles.visitors', 'Visitors'),
    formsSent: t('ui:widgets.domain.visitorTiles.formsSent', 'Forms sent'),
    productViews: t('ui:widgets.domain.visitorTiles.productViews', 'Product views'),
  };

  return (
    <div className="flex h-full flex-col gap-2 px-[var(--widget-pad)] pb-[var(--widget-pad)]" data-widget="visitor-tiles" data-state={none ? 'none' : 'some'}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {VISITOR_TILES.map((tile) => {
          const value = row[tile];
          const before = row[`${tile}Before`];
          const delta =
            none || value === null || before === null
              ? null
              : computeDelta({ value, prior: before }, tile === 'formsSent' ? 'abs' : 'pct', 'plain', options);
          return (
            <div key={tile} className="flex min-w-0 flex-col gap-1" data-tile={tile}>
              <p className="flex items-center gap-1 truncate text-body-sm text-fg-muted">
                <span className="truncate">{labels[tile]}</span>
                {tile === 'visitors' ? (
                  <Popover>
                    <PopoverTrigger asChild>
                      <IconButton size="sm" label={t('ui:widgets.domain.visitorTiles.estimateLabel', 'Why an estimate')}>
                        <Info size={13} aria-hidden="true" />
                      </IconButton>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="max-w-72 text-body-sm text-fg-muted">
                      <p className="font-semibold text-fg">{t('ui:widgets.domain.visitorTiles.estimateTitle', 'An estimate')}</p>
                      <p>
                        {t(
                          'ui:widgets.domain.visitorTiles.estimateBody',
                          'Different visitors are counted once a day, without a cookie, so this number is close but not exact. A person who comes back on another day counts again that day.',
                        )}
                      </p>
                    </PopoverContent>
                  </Popover>
                ) : null}
              </p>
              {none || value === null ? (
                <MonoText className="block text-[22px] font-bold leading-tight text-fg-muted">—</MonoText>
              ) : (
                <MonoText className="block truncate text-[22px] font-bold leading-tight text-fg">
                  {tile === 'visitors' ? (
                    <span className="me-1 font-sans text-body-sm font-medium text-fg-muted">{t('ui:widgets.domain.visitorTiles.about', 'About')}</span>
                  ) : null}
                  {formatMetricValue(value, 'plain', options)}
                </MonoText>
              )}
              {none ? (
                <span className="text-body-sm text-fg-muted">{t('ui:widgets.domain.visitorTiles.none', 'No visits yet')}</span>
              ) : delta === null ? null : (
                <span>
                  <DeltaPill trend={delta.trend}>{delta.text}</DeltaPill>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {row.leftOut === 1 ? (
        <p className="text-caption text-fg-muted" data-part="held-back">
          {t('ui:widgets.domain.visitorTiles.leftOut', 'Product views of rows you can read only some of are left out.')}
        </p>
      ) : null}
    </div>
  );
}
