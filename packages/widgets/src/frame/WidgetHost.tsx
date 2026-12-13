// SPDX-License-Identifier: AGPL-3.0-only
import { DropdownMenuItem, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from '@adminium/ui';
import { Download, FileSpreadsheet, FileText, Image, ImageDown } from 'lucide-react';
import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { useMaybeI18n, useMaybeT } from '../lib/i18n.js';

import type { ChartTable, ChartTableOptions } from '../lib/chart-table.js';
import { formatChartMoney, formatMetricValue, formatOptionsOf, type MetricFormat } from '../lib/format.js';
import type { WidgetSharedConfig } from '../registry/shared-config.js';
import { pickLocalized, type Localized } from '../lib/localized.js';
import { isEmptyData } from '../registry/data-empty.js';
import { logConfigWarnings, validateConfigAgainst, widgetRegistry } from '../registry/index.js';
import type { ParsedConfig } from '../registry/index.js';
import { widgetMissingDefinition } from '../registry/widget-missing.js';
import { SkeletonSilhouette } from './SkeletonSilhouette.js';
import { WidgetFrame } from './WidgetFrame.js';
import type { WidgetFrameState } from './WidgetFrame.js';
import { useExternalWidgetResolver } from './ExternalWidgetsContext.js';
import { useResolvedWidgetId } from './WidgetRuntimeContext.js';
import type { WidgetDefinition, WidgetEvent } from '../registry/types.js';

/**
 * The data state handed to WidgetHost by the page renderer. DECISION:
 * @adminium/widgets stays free of @tanstack/react-query — the
 * `useWidgetData` hook (TanStack Query, batching, refreshInterval, params)
 * lives in apps/dashboard (binding layer), and this shape mirrors a
 * TanStack Query result so the hook's output spreads straight in. Storybook
 * and demo mode pass `{ status: 'success', data: demoData(seed) }`
 * directly.
 */
export interface WidgetDataState<T = unknown> {
  status: 'loading' | 'error' | 'success';
  data?: T | undefined;
  error?: unknown;
  refetch?: (() => void) | undefined;
  /** Stale-while-revalidate: true keeps `loaded` + header spinner. */
  isRefetching?: boolean | undefined;
}

/** A figure's answer as a table, to be written as a file: what the card's title says, and its rows. */
export interface FigureFile {
  title: string;
  table: ChartTable;
}

export interface WidgetHostProps {
  /** Registry id from the stored page config (`layout.items[].widget`). */
  widgetId: string;
  /** Widget instance id (`layout.items[].i`, nanoid). */
  instanceId: string;
  /** Raw stored instance config — validated here on mount. */
  config?: unknown;
  data: WidgetDataState;
  onEvent?: ((event: WidgetEvent) => void) | undefined;
  /** Drag-grip render slot, forwarded to WidgetFrame (edit mode, M7). */
  dragGrip?: ReactNode | (() => ReactNode) | undefined;
  /**
   * Host kebab items, rendered AFTER the ones the host builds from the
   * definition's capabilities (currently "Export PNG").
   */
  menu?: ReactNode | undefined;
  /** A host's note at the end of the header (see `WidgetFrame`'s `chip`). */
  chip?: ReactNode | undefined;
  /**
   * The host writes a figure's Excel file (the server writes workbooks): with it, the menu ends in one "Download" item
   * that opens PNG (when the card can be drawn as a picture), CSV and Excel, each made from the answer the card shows
   * ({@link FigureFile}). The PNG and the CSV are made here.
   */
  onExcel?: ((file: FigureFile) => void) | undefined;
  /**
   * Info popover content override (defaults to the definition's descriptionKey).
   * Explicit `null` SUPPRESSES the popover: a frameless page-placement widget
   * that is the whole page body (the builder canvas) otherwise grows a header
   * band holding nothing but the ⓘ, which offsets it from its sibling panes.
   */
  info?: ReactNode | undefined;
  /**
   * Registry override for tests and the manifest extension host; defaults to
   * the global registry.
   */
  registry?: ReadonlyMap<string, WidgetDefinition> | undefined;
  /** No card chrome: for a widget that draws its own cards and is the whole page body. */
  frameless?: boolean | undefined;
}

const noopEvent = (): void => {};

function errorMessageOf(error: unknown): string | undefined {
  if (error instanceof Error && error.message !== '') return error.message;
  if (typeof error === 'string' && error !== '') return error;
  return undefined;
}

/**
 * The words a config carries in several languages, each picked for the page's
 * locale: the title (`titles`), the subtitle (`subtitles`), a KPI's caption
 * (`metricLabels`), the empty state's title and body (`emptyState.titles`
 * / `.bodies`, over `titleKey` / `bodyKey`) and a table card's column
 * headings (`columns[].labels`). Absent maps leave the config as it was.
 */
export function localizedConfig(raw: Record<string, unknown>, locale: string | undefined): Record<string, unknown> {
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
  let out = raw;
  for (const [key, map] of [
    ['title', 'titles'],
    ['subtitle', 'subtitles'],
    ['metricLabel', 'metricLabels'],
  ] as const) {
    const translations = raw[map] as Localized | undefined;
    if (translations !== undefined) out = { ...out, [key]: pickLocalized(text(raw[key]), translations, locale) };
  }
  const empty = raw['emptyState'] as { titleKey?: string; bodyKey?: string; titles?: Localized; bodies?: Localized } | undefined;
  if (empty !== undefined && (empty.titles !== undefined || empty.bodies !== undefined)) {
    const titleKey = pickLocalized(empty.titleKey, empty.titles, locale);
    const bodyKey = pickLocalized(empty.bodyKey, empty.bodies, locale);
    out = { ...out, emptyState: { ...empty, ...(titleKey === undefined ? {} : { titleKey }), ...(bodyKey === undefined ? {} : { bodyKey }) } };
  }
  // A table card's column headings (`columns[].labels`), each picked as the title is.
  const columns = raw['columns'];
  if (Array.isArray(columns) && columns.some((column) => (column as { labels?: unknown } | null)?.labels !== undefined)) {
    out = { ...out, columns: columns.map((column: { label?: string; labels?: Localized } | null) => (column?.labels === undefined ? column : { ...column, label: pickLocalized(text(column.label), column.labels, locale) })) };
  }
  return out;
}

/**
 * WidgetHost — binds a WidgetDefinition + stored instance config + a data
 * state to WidgetFrame and the lazy widget component:
 *
 * - unknown widget id → the `widget-missing` system card, never a crash;
 * - `map-*` → `map-choropleth-grid` under the offline asset policy, so the
 * desktop app never imports a map engine (registry/offline.ts);
 * - `validateInstanceConfig` on mount, per-field default fallback + one
 *   structured console warning;
 * - loading → skeleton silhouette; error → error card + Retry (refetch);
 * - success + `isEmpty(data)` per the definition's dataContract → empty state;
 * - lazy chunk loading → Suspense falls back to the same silhouette;
 * - `capabilities.exportPng` → an "Export PNG" kebab item over the rendered
 *   SVG (lib/export.ts). The capability is the gate: 42 definitions advertise
 *   it, and this is what makes the flag mean something.
 */
export function WidgetHost({
  widgetId,
  instanceId,
  config,
  data,
  onEvent,
  dragGrip,
  menu,
  chip,
  onExcel,
  info,
  registry,
  frameless: framelessProp,
}: WidgetHostProps) {
  const map = registry ?? widgetRegistry;
  // The offline asset policy, applied BEFORE the map is read — resolving the id
  // is what keeps the map chunk (and MapLibre behind it) from ever being imported
  // in the desktop shell. Identity online, so self-host/Cloud are untouched. A
  // custom `registry` that lacks the fallback target renders widget-missing
  // rather than the map: in an offline runtime that is the conservative answer,
  // and `registry/offline.test.tsx` pins the target's presence in the real map.
  const resolvedId = useResolvedWidgetId(widgetId);
  // The registry first, so a host's own widgets can never shadow a registry id.
  const external = useExternalWidgetResolver();
  const registered = map.get(resolvedId);
  const resolved = registered ?? external?.(resolvedId);
  const missing = resolved === undefined;
  const definition = resolved ?? widgetMissingDefinition;

  const parsed: ParsedConfig = useMemo(() => {
    const validated = validateConfigAgainst(definition, config);
    if (!missing) return validated;
    // Carry the missing id for the fallback card, plus a structured warning.
    return {
      config: { ...validated.config, missingId: widgetId },
      warnings: [
        {
          widgetId,
          path: '',
          code: 'unknown-widget',
          message: `No widget registered as '${widgetId}'; rendering the widget-missing fallback`,
        },
        ...validated.warnings,
      ],
    };
  }, [definition, missing, widgetId, config]);

  useEffect(() => {
    logConfigWarnings(instanceId, parsed);
  }, [instanceId, parsed]);

  /*
   * A figure that is the whole team's, asked by somebody whose role reads
   * only some of the rows it is worked out from: the server refuses it
   * (`TEAM_FIGURE_WHOLE_ONLY`). That is no failure and there is nothing to
   * try again: the card says so in plain words, with no figure at all.
   */
  const refusal = data.status === 'error' ? (data.error as { code?: unknown } | null | undefined)?.code : undefined;
  const wholeOnly = refusal === 'TEAM_FIGURE_WHOLE_ONLY';
  // The leave figure by team, while the install has the absence-by-team report switched off: a setting, no failure either.
  const switchedOff = refusal === 'LEAVE_TEAM_REPORT_OFF';
  // A figure that would split a desk's work by person, while the desk keeps its figures to teams: a setting, named.
  const personOff = refusal === 'DESK_PER_PERSON_OFF';
  const personSwitch = personOff ? (data.error as { details?: { switch?: unknown } } | null | undefined)?.details?.switch : undefined;
  // A figure a newer version saved (a word this build does not know): no failure, an update to make.
  const tooNew = refusal === 'DESCRIPTOR_TOO_NEW';
  const state: WidgetFrameState = missing
    ? 'loaded'
    : data.status === 'loading'
      ? 'skeleton'
      : wholeOnly || switchedOff || personOff || tooNew
        ? 'empty'
        : data.status === 'error'
        ? 'error'
        : isEmptyData(data.data, definition.dataContract)
          ? 'empty'
          : 'loaded';

  const t = useMaybeT();
  const locale = useMaybeI18n()?.locale;
  // A card's words in the page's language, when the config carries their translations.
  const cfg = useMemo(() => localizedConfig(parsed.config, locale), [parsed.config, locale]);
  const emptyOverride = cfg.emptyState as
    | { icon?: string; titleKey?: string; bodyKey?: string }
    | undefined;

  // A chart's figures as a table: its text alternative, and what "Show data" shows.
  const chartData = state === 'loaded' && (definition.family === 'charts' || definition.family === 'geo') ? data.data : undefined;
  const dataTable = useMemo(() => {
    if (chartData === undefined) return undefined;
    const tag = locale?.replace(/_/g, '-');
    const unit = (cfg.binding as { bucket?: { unit?: string } } | undefined)?.bucket?.unit;
    // Periods read as the chart's axis reads them: days and longer in UTC fields (the server cut them on the venue's
    // calendar), the hours of a day as wall hours, and an hour bucket on this device's clock.
    const dates = new Intl.DateTimeFormat(
      tag,
      unit === 'hour-of-day' ? { hour: 'numeric', timeZone: 'UTC' } : unit === 'hour' ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium', timeZone: 'UTC' },
    );
    // Figures as the card formats its own (a money card's in its currency), else as numbers.
    const metricFormat = typeof cfg.metricFormat === 'string' ? (cfg.metricFormat as MetricFormat) : undefined;
    const formatOptions = formatOptionsOf(cfg as Pick<WidgetSharedConfig, 'format'>);
    const numbers = new Intl.NumberFormat(formatOptions.locale ?? tag);
    const shares = new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: 1 });
    const series = cfg.series as { label: string; labels?: Localized }[] | undefined;
    const options: ChartTableOptions = {
      words: {
        period: t('ui:frame.data.period', 'Period'),
        value: t('ui:frame.data.value', 'Value'),
        prior: t('ui:frame.data.prior', 'Period before'),
        category: t('ui:frame.data.category', 'Category'),
        share: t('ui:frame.data.share', 'Share'),
        row: t('ui:frame.data.row', 'Row'),
        from: t('ui:frame.data.from', 'From'),
        to: t('ui:frame.data.to', 'To'),
        min: t('ui:frame.data.min', 'Lowest'),
        q1: t('ui:frame.data.q1', 'Lower quarter'),
        median: t('ui:frame.data.median', 'Middle'),
        q3: t('ui:frame.data.q3', 'Upper quarter'),
        max: t('ui:frame.data.max', 'Highest'),
        open: t('ui:frame.data.open', 'Open'),
        high: t('ui:frame.data.high', 'High'),
        low: t('ui:frame.data.low', 'Low'),
        close: t('ui:frame.data.close', 'Close'),
        place: t('ui:frame.data.place', 'Place'),
      },
      number: (value) => (metricFormat === undefined ? numbers.format(value) : formatMetricValue(value, metricFormat, formatOptions)),
      // A figure the answer says is money: in the card's currency, else the plain number (walk fix E3).
      money: (value) => formatChartMoney(value, { ...formatOptions, locale: formatOptions.locale ?? tag }),
      percent: (fraction) => shares.format(fraction),
      period: (iso) => {
        const at = new Date(iso);
        return Number.isNaN(at.getTime()) ? iso : dates.format(at);
      },
      seriesNames: series?.map((entry) => pickLocalized(entry.label, entry.labels, locale)),
    };
    const title = typeof cfg.title === 'string' && cfg.title !== '' ? cfg.title : definition.id;
    const subtitle = typeof cfg.subtitle === 'string' && cfg.subtitle !== '' ? cfg.subtitle : undefined;
    return { data: chartData, options, caption: subtitle === undefined ? title : `${title} · ${subtitle}` };
  }, [chartData, cfg, locale, t, definition.id]);

  // The definition's descriptionKey is an i18n key, not display text — resolve
  // it here (humanized widget id as the dangling-key fallback) so the info
  // popover never shows a raw `widgets.…` string. An explicit `info` override
  // is host-authored content and passes through untouched.
  const humanizedId = definition.id.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
  // The key IS the runtime value here: every registry definition declares its
  // own `descriptionKey`, host-registered widgets included, so this generic
  // host cannot enumerate the set. `ui:` only selects the namespace, and the
  // humanized widget id is the dangling-key fallback.
  // An explicit `null` SUPPRESSES the popover, so the test is `=== undefined`,
  // not `??`: `??` would read the suppressing null as "nothing was passed".
  // A host's own widget (`ExternalWidgetsContext.tsx`) has no catalogue text,
  // so it gets no popover unless the host passes one.
  const hostWidget = registered === undefined && resolved !== undefined;
  let resolvedInfo = info;
  if (resolvedInfo === undefined && !hostWidget) {
    // i18n-dynamic-key: per-definition descriptionKey from an open registry.
    resolvedInfo = t(`ui:${definition.descriptionKey}`, humanizedId);
  }

  const Component = definition.component;
  const frameless = framelessProp ?? definition.placement === 'page';

  // Raster export (`capabilities.exportPng`). The module is dynamic
  // it is DOM-only code nobody has clicked yet, and the dashboard entry chunk
  // is on a ratchet (apps/dashboard/scripts/check-entry-budget.mjs).
  const frameRef = useRef<HTMLElement | null>(null);
  const exportTitle = typeof cfg.title === 'string' && cfg.title !== '' ? cfg.title : definition.id;
  const exportPng = useCallback(() => {
    const root = frameRef.current;
    if (root === null) return;
    void import('../lib/export.js')
      .then(async ({ exportElementAsPng }) => exportElementAsPng(root, exportTitle))
      .catch((error: unknown) => {
        // No toast queue reaches the frame; a widget that cannot rasterize is
        // a capability-flag bug, so it surfaces the same way a bad instance
        // config does (registry/index.ts logConfigWarnings).
        console.warn('[widgets] PNG export failed', { instanceId, widgetId: definition.id, error });
      });
  }, [instanceId, definition.id, exportTitle]);

  // "Download", not "Export": in Adminium "Export" names the QUEUED server-side
  // export-run that lands an artifact on the Data exports page, and
  // this item does the opposite — it rasterizes what is already on screen and
  // hands the browser a file. `ui:widgets.media.download` is this package's
  // existing shared download label (AttachmentList, UploadProgressList), so the
  // item is translated in all 8 locales the day it ships rather than falling
  // back to English behind a key the `ui` bundle does not carry yet.
  // A table to download, made when asked (the module is the "Show data" table's, never in the first paint).
  const loadedData = state === 'loaded' ? data.data : undefined;
  const download = useCallback(
    (format: 'csv' | 'xlsx') => {
      if (onExcel === undefined || loadedData === undefined) return;
      const words = {
        period: t('ui:frame.data.period', 'Period'),
        value: t('ui:frame.data.value', 'Value'),
        prior: t('ui:frame.data.prior', 'Period before'),
        category: t('ui:frame.data.category', 'Category'),
        share: t('ui:frame.data.share', 'Share'),
        row: t('ui:frame.data.row', 'Row'),
        from: t('ui:frame.data.from', 'From'),
        to: t('ui:frame.data.to', 'To'),
        min: t('ui:frame.data.min', 'Lowest'),
        q1: t('ui:frame.data.q1', 'Lower quarter'),
        median: t('ui:frame.data.median', 'Middle'),
        q3: t('ui:frame.data.q3', 'Upper quarter'),
        max: t('ui:frame.data.max', 'Highest'),
        open: t('ui:frame.data.open', 'Open'),
        high: t('ui:frame.data.high', 'High'),
        low: t('ui:frame.data.low', 'Low'),
        close: t('ui:frame.data.close', 'Close'),
        place: t('ui:frame.data.place', 'Place'),
      };
      void Promise.all([import('../lib/figure-file.js'), import('../lib/export.js')]).then(([{ figureTableOf }, { rowsToCsv, downloadFile, exportFilename }]) => {
        const table = figureTableOf(loadedData, exportTitle, words);
        if (table === null) return;
        if (format === 'xlsx') {
          onExcel({ title: exportTitle, table });
          return;
        }
        const rows = table.rows.map((row) => Object.fromEntries(table.headers.map((header, n) => [header, table.numeric[n] === true && row[n] !== '' ? Number(row[n]) : row[n]])));
        downloadFile(new Blob([rowsToCsv(table.headers, rows)], { type: 'text/csv;charset=utf-8' }), exportFilename(exportTitle, 'csv'));
      });
    },
    [onExcel, loadedData, exportTitle, t],
  );

  const menuItems =
    onExcel !== undefined ? (
      <>
        {menu}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger icon={<Download />}>{t('ui:widgets.media.download', 'Download')}</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {definition.capabilities?.exportPng === true ? (
              <DropdownMenuItem icon={<Image />} onSelect={exportPng}>
                {t('ui:widgets.download.png', 'PNG')}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem icon={<FileText />} disabled={loadedData === undefined} onSelect={() => download('csv')}>
              {t('ui:widgets.download.csv', 'CSV')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<FileSpreadsheet />} disabled={loadedData === undefined} onSelect={() => download('xlsx')}>
              {t('ui:widgets.download.excel', 'Excel')}
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </>
    ) : definition.capabilities?.exportPng !== true ? (
      menu
    ) : (
      <>
        <DropdownMenuItem icon={<ImageDown />} onSelect={exportPng}>
          {t('ui:widgets.media.download', 'Download')}
        </DropdownMenuItem>
        {menu}
      </>
    );

  return (
    <WidgetFrame
      state={state}
      containerRef={frameRef}
      title={typeof cfg.title === 'string' ? cfg.title : undefined}
      // `subtitle` has been in `widgetSharedConfigSchema` since the beginning
      // and had ZERO consumers repo-wide — it rendered as field #2 of every
      // widget's config drawer and did nothing when set. This is the consumer.
      subtitle={typeof cfg.subtitle === 'string' && cfg.subtitle !== '' ? cfg.subtitle : undefined}
      bleed={cfg.bleed === true}
      dataTable={dataTable}
      info={resolvedInfo ?? undefined}
      menu={menuItems}
      chip={chip}
      dragGrip={dragGrip}
      skeleton={definition.skeleton}
      // titleKey/bodyKey are i18n keys — the dashboard resolves them via
      // @adminium/i18n; passed through raw here so overrides stay visible
      // even before the i18n hookup (wires the translator).
      empty={
        wholeOnly
          ? {
              title: t('ui:widgets.system.wholeOnly.title', 'For the whole team only'),
              body: t('ui:widgets.system.wholeOnly.body', 'This figure is the whole team’s. It is not shown to you, because your role reads only some of the rows it is worked out from.'),
            }
          : switchedOff
            ? {
                title: t('ui:widgets.system.switchedOff.title', 'Switched off'),
                body: t('ui:widgets.system.switchedOff.body', 'The absence by team report is switched off. It can be switched on in Settings.'),
              }
            : personOff
              ? {
                  title: t('ui:widgets.system.personOff.title', 'Kept to the team'),
                  body: t('ui:widgets.system.personOff.body', 'This figure would be about one person. The desk keeps its figures to teams while “{name}” is off.', { name: typeof personSwitch === 'string' ? personSwitch : '' }),
                }
              : tooNew
              ? {
                  title: t('ui:widgets.system.tooNew.title', 'Update to see this figure'),
                  body: t('ui:widgets.system.tooNew.body', 'This figure was saved by a newer version of Adminium. Reload the page; if it stays, the server needs an update.'),
                }
              : emptyOverride === undefined
                ? undefined
                : { title: emptyOverride.titleKey, body: emptyOverride.bodyKey }
      }
      errorMessage={data.status === 'error' ? errorMessageOf(data.error) : undefined}
      onRetry={data.refetch}
      refetching={data.isRefetching === true}
      frameless={frameless}
      testId={typeof cfg.testId === 'string' ? cfg.testId : undefined}
    >
      <Suspense fallback={<SkeletonSilhouette variant={definition.skeleton} />}>
        <Component
          config={cfg}
          data={data.data}
          instanceId={instanceId}
          onEvent={onEvent ?? noopEvent}
        />
      </Suspense>
    </WidgetFrame>
  );
}
