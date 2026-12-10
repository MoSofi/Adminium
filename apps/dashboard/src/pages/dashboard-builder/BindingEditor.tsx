// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Binding editor — the surface that authors a widget's `config.binding`.
 *
 * WHY IT EXISTS. `binding` is `.optional()` on the shared widget config schema,
 * so `placement.ts#insertWidget`'s `configSchema.safeParse({})` produces a
 * config with NO `binding` key. `extractBindings` skips such an item, the
 * dashboard hands it `null`, and `page-dashboard` falls through to the widget's
 * own `demoData(seed)` — in production, permanently. Every widget a user drags
 * onto a dashboard was in that state, because nothing anywhere could author a
 * query. This is that surface.
 *
 * WHAT IT AUTHORS IS WHAT THE ENGINE WRITES. All of the translation and every
 * per-shape rule live in `./bindingDraft.ts`, which mirrors the generator's own
 * `descriptor()` helper (packages/widgets/src/registry/candidates.ts); this file
 * is the presentation over it. A hand-authored binding and a generated one are
 * the same object and reach the compiler through the same path.
 *
 * WHO COMES BACK, HOW FAR ROWS GET. A widget that draws a grid of rows by
 * columns may read a cohort instead of a query, and one that draws a value per
 * category a funnel: "What it reads" switches the form to
 * `./CohortFunnelForms.tsx`, whose rules are `./cohortFunnelDraft.ts`.
 *
 * IDENTIFIERS COME FROM THE SNAPSHOT, NEVER FROM TYPING. The server compiles
 * against the connection's active schema snapshot and rejects anything else with
 * a 422 `UNKNOWN_IDENTIFIER` (apps/server/src/widget-data/compiler.ts). A
 * free-text table or column box would therefore be a box for authoring broken
 * bindings, so every identifier control here is a picker over the snapshot and
 * the editor refuses to open a form at all when no snapshot exists.
 */

import { useQuery } from '@tanstack/react-query';
import { Database, Plus, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Combobox,
  FormField,
  IconButton,
  Input,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  NumberStepper,
  Select,
  Spinner,
} from '@adminium/ui';
import type { WidgetDefinition } from '@adminium/widgets';
import type { CompilableDataShape, QueryDescriptor } from '@adminium/engine/config';

import { t } from '../../i18n/t.js';
import { studioApi, type SchemaColumn, type SchemaTable } from '../../studio/api.js';
import { ColumnPicker, Section } from './bindingControls.js';
import { CohortForm, FunnelForm, choicesOf } from './CohortFunnelForms.js';
import {
  cohortFromDescriptor,
  descriptorFromCohort,
  descriptorFromFunnel,
  emptyCohort,
  emptyFunnel,
  funnelFromDescriptor,
  readKindOf,
  readKindsFor,
  specialIsLossy,
  type CohortDraft,
  type FunnelDraft,
  type ReadKind,
  type SpecialIssue,
} from './cohortFunnelDraft.js';
import {
  BUCKET_UNITS,
  FILTER_OPS,
  MEASURE_FNS,
  authorableShapes,
  controlsFor,
  descriptorFromDraft,
  draftFromDescriptor,
  draftIsLossy,
  emptyDraft,
  opTakesValue,
  rolesFor,
  withShape,
  type BindingDraft,
  type BindingIssue,
  type DraftFilter,
  type FilterOp,
  type MeasureFn,
  type SelectRole,
  type SelectRoleKey,
  type ValueKind,
} from './bindingDraft.js';

export interface BindingEditorProps {
  /** The page's connection (`page.source.connectionId`); the descriptor's scope. */
  connectionId: string | null | undefined;
  definition: WidgetDefinition;
  widgetName: string;
  /**
   * The widget's CURRENT binding, read off the SPARSE stored config — never off
   * `validateConfigAgainst(...).config`, which would materialize defaults.
   */
  binding: QueryDescriptor | undefined;
  onSave: (descriptor: QueryDescriptor) => void;
  /** Drop `config.binding` entirely, putting the widget back on demo data. */
  onClear: () => void;
  onClose: () => void;
}

/* ---------------------------------------------------------------- labels */

/**
 * Shape names in the picker. A static map and not a template key: the
 * compilable set is closed and enumerable, so every string here is a literal
 * key the i18n sweep can find.
 */
const SHAPE_LABEL: Record<CompilableDataShape, () => string> = {
  'single-metric': () => t('builder.binding.shape.singleMetric', 'A single number'),
  'metric+delta': () => t('builder.binding.shape.metricDelta', 'A number, compared to the period before'),
  timeseries: () => t('builder.binding.shape.timeseries', 'A value over time'),
  'multi-timeseries': () => t('builder.binding.shape.multiTimeseries', 'One line over time per category'),
  categorical: () => t('builder.binding.shape.categorical', 'A value per category'),
  matrix: () => t('builder.binding.shape.matrix', 'A grid of rows by columns'),
  distribution: () => t('builder.binding.shape.distribution', 'The spread of one column'),
  'record-list': () => t('builder.binding.shape.recordList', 'A list of rows'),
  record: () => t('builder.binding.shape.record', 'One row'),
  stream: () => t('builder.binding.shape.stream', 'A live feed of recent rows'),
  'calendar-events': () => t('builder.binding.shape.calendarEvents', 'Dated events'),
  'hierarchy/tree': () => t('builder.binding.shape.tree', 'A value per category, split in two levels'),
  'geo-points': () => t('builder.binding.shape.geoPoints', 'A value per place or region'),
  flows: () => t('builder.binding.shape.flows', 'How much moves from one category to another'),
  ohlc: () => t('builder.binding.shape.ohlc', 'Open, high, low and close per period'),
  'boolean-map': () => t('builder.binding.shape.booleanMap', 'An on/off flag per key'),
};

const MEASURE_LABEL: Record<MeasureFn, () => string> = {
  count: () => t('builder.binding.fn.count', 'Count of rows'),
  count_distinct: () => t('builder.binding.fn.countDistinct', 'Count of distinct values'),
  sum: () => t('builder.binding.fn.sum', 'Sum'),
  avg: () => t('builder.binding.fn.avg', 'Average'),
  median: () => t('builder.binding.fn.median', 'Median'),
  min: () => t('builder.binding.fn.min', 'Minimum'),
  max: () => t('builder.binding.fn.max', 'Maximum'),
};

/**
 * Filter operators. The six comparisons are mathematical symbols, which are the
 * same in every locale and so carry no key; only the word-shaped operators are
 * translated.
 */
const FILTER_OP_LABEL: Record<FilterOp, () => string> = {
  eq: () => '=',
  neq: () => '≠',
  gt: () => '>',
  gte: () => '≥',
  lt: () => '<',
  lte: () => '≤',
  in: () => t('builder.binding.op.in', 'is one of'),
  like: () => t('builder.binding.op.like', 'contains'),
  ilike: () => t('builder.binding.op.ilike', 'contains (any case)'),
  is_null: () => t('builder.binding.op.isNull', 'is empty'),
  not_null: () => t('builder.binding.op.notNull', 'is not empty'),
  between: () => t('builder.binding.op.between', 'is between'),
};

const BUCKET_UNIT_LABEL: Record<(typeof BUCKET_UNITS)[number], () => string> = {
  hour: () => t('builder.binding.unit.hour', 'Hourly'),
  day: () => t('builder.binding.unit.day', 'Daily'),
  week: () => t('builder.binding.unit.week', 'Weekly'),
  month: () => t('builder.binding.unit.month', 'Monthly'),
  quarter: () => t('builder.binding.unit.quarter', 'Quarterly'),
  year: () => t('builder.binding.unit.year', 'Yearly'),
};

const WINDOW_UNIT_LABEL: Record<(typeof BUCKET_UNITS)[number], () => string> = {
  hour: () => t('builder.binding.windowUnit.hour', 'hours'),
  day: () => t('builder.binding.windowUnit.day', 'days'),
  week: () => t('builder.binding.windowUnit.week', 'weeks'),
  month: () => t('builder.binding.windowUnit.month', 'months'),
  quarter: () => t('builder.binding.windowUnit.quarter', 'quarters'),
  year: () => t('builder.binding.windowUnit.year', 'years'),
};

/**
 * Labels for the positional projection slots (`bindingDraft.SELECT_ROLES`). One
 * literal key per slot so the i18n sweep can find them; a slot with no entry
 * here would render its raw key, which the exhaustive `Record` prevents.
 */
/** What a binding reads, in the picker. */
const READ_KIND_LABEL: Record<ReadKind, () => string> = {
  'table-query': () => t('builder.binding.kind.query', 'Rows of the table'),
  cohort: () => t('builder.binding.kind.cohort', 'Who comes back (a cohort)'),
  funnel: () => t('builder.binding.kind.funnel', 'How far rows get (a funnel)'),
};

const SELECT_ROLE_LABEL: Record<SelectRoleKey, () => string> = {
  date: () => t('builder.binding.event.date', 'Start date column'),
  title: () => t('builder.binding.event.title', 'Title column'),
  category: () => t('builder.binding.event.category', 'Category column (optional)'),
  end: () => t('builder.binding.event.end', 'End date column (optional)'),
  flagKey: () => t('builder.binding.role.flagKey', 'Key column'),
  flagValue: () => t('builder.binding.role.flagValue', 'On/off column'),
};

/* ------------------------------------------------------------- snapshot */

const NUMERIC_TYPES: ReadonlySet<string> = new Set(['integer', 'bigint', 'decimal', 'float']);
const TEMPORAL_TYPES: ReadonlySet<string> = new Set(['date', 'time', 'timestamp', 'timestamptz']);
/**
 * Coordinates only. Narrower than {@link NUMERIC_TYPES} on purpose: the server
 * classifies a `geo-points` projection's coordinate pair by logical type, and
 * an integer column offered here would author a binding the shaper reads back
 * as a region code (apps/server/src/widget-data/shapers.ts `geoColumnRoles`).
 */
const REAL_TYPES: ReadonlySet<string> = new Set(['decimal', 'float']);

/** The column list a positional slot may be filled from. */
function columnsForRole(
  kind: SelectRole['kind'],
  lists: { all: SchemaColumn[]; temporal: SchemaColumn[]; numeric: SchemaColumn[]; real: SchemaColumn[] },
): SchemaColumn[] {
  switch (kind) {
    case 'temporal':
      return lists.temporal;
    case 'numeric':
      return lists.numeric;
    case 'real':
      return lists.real;
    default:
      return lists.all;
  }
}

/** How a filter operand on this column is typed back out of its text control. */
function valueKindOfColumn(column: SchemaColumn | undefined): ValueKind {
  if (column === undefined) return 'text';
  if (NUMERIC_TYPES.has(column.logicalType)) return 'number';
  if (column.logicalType === 'boolean') return 'boolean';
  return 'text';
}

/** `public.orders`, or bare `orders` on an engine with no schemas. */
function tableKeyOf(table: { schema: string; name: string }): string {
  return table.schema === '' ? table.name : `${table.schema}.${table.name}`;
}

/* -------------------------------------------------------------- controls */

/* ---------------------------------------------------------------- editor */

export function BindingEditor({
  connectionId,
  definition,
  widgetName,
  binding,
  onSave,
  onClear,
  onClose,
}: BindingEditorProps) {
  const shapes = useMemo(() => authorableShapes(definition.dataContract), [definition]);

  // Mounted only while open, so the initializer runs once per opening — the
  // form always starts from what is stored rather than from a stale draft.
  const [draft, setDraft] = useState<BindingDraft>(() => {
    if (binding !== undefined) return draftFromDescriptor(binding);
    return emptyDraft(connectionId ?? '', shapes[0] ?? 'single-metric');
  });
  const kinds = useMemo(() => readKindsFor(shapes), [shapes]);
  const [kind, setKind] = useState<ReadKind>(() => {
    const stored = readKindOf(binding);
    return kinds.includes(stored) ? stored : 'table-query';
  });
  const [cohort, setCohort] = useState<CohortDraft>(() => (binding?.kind === 'cohort' ? cohortFromDescriptor(binding) : emptyCohort()));
  const [funnel, setFunnel] = useState<FunnelDraft>(() => (binding?.kind === 'funnel' ? funnelFromDescriptor(binding) : emptyFunnel()));
  // Issues stay silent until the user asks to save: an editor that opens
  // covered in red errors reads as broken rather than as unfinished.
  const [attempted, setAttempted] = useState(false);

  // SAME REQUEST, SAME CACHE KEY as the three Studio surfaces that already read
  // this snapshot (studio/connect/steps/TablesStep, studio/pages/NewPageScreen,
  // studio/pages/EditPageScreen all key `studioApi.getSchema` on
  // ['studio','schema',connectionId]). A private key here would fork the cache:
  // the editor would refetch a snapshot Studio just loaded, and — the reason it
  // matters — it would NOT be invalidated when something invalidates the Studio
  // key after a re-introspection. The empty state below tells the user to "Run
  // introspection in Studio, then reopen this editor"; on a forked key that
  // instruction would be a lie for `staleTime`. `?? null` matches
  // NewPageScreen's disabled-state key rather than minting a third variant.
  const schemaQuery = useQuery({
    queryKey: ['studio', 'schema', connectionId ?? null] as const,
    enabled: typeof connectionId === 'string' && connectionId !== '',
    staleTime: 5 * 60_000,
    queryFn: () => studioApi.getSchema(connectionId as string),
  });

  const tables = useMemo<SchemaTable[]>(
    () => (schemaQuery.data?.model.tables ?? []).filter((table) => table.system !== true),
    [schemaQuery.data],
  );
  const currentKey = draft.table === '' ? '' : tableKeyOf({ schema: draft.schema, name: draft.table });
  const currentTable = useMemo(
    () => tables.find((table) => tableKeyOf(table) === currentKey),
    [tables, currentKey],
  );
  const columns = currentTable?.columns ?? [];
  const temporalColumns = useMemo(
    () => columns.filter((column) => TEMPORAL_TYPES.has(column.logicalType)),
    [columns],
  );
  const numericColumns = useMemo(
    () => columns.filter((column) => NUMERIC_TYPES.has(column.logicalType)),
    [columns],
  );
  const realColumns = useMemo(
    () => columns.filter((column) => REAL_TYPES.has(column.logicalType)),
    [columns],
  );

  const controls = controlsFor(draft.shape);
  const enums = useMemo(() => schemaQuery.data?.model.enums ?? [], [schemaQuery.data]);
  const built = useMemo(() => {
    if (kind === 'table-query') return descriptorFromDraft(draft);
    const source = { connectionId: draft.connectionId, schema: draft.schema, table: draft.table, sourceType: draft.sourceType };
    if (kind === 'cohort') return descriptorFromCohort(source, cohort);
    const choices = choicesOf(currentTable?.columns.find((column) => column.name === funnel.stageColumn), enums) ?? [];
    return descriptorFromFunnel(source, funnel, choices);
  }, [kind, draft, cohort, funnel, currentTable, enums]);
  const issues: readonly (BindingIssue | SpecialIssue)[] = built.ok ? [] : built.issues;
  const showIssue = useCallback(
    (issue: BindingIssue | SpecialIssue): boolean => attempted && issues.includes(issue),
    [attempted, issues],
  );

  const lossy = binding !== undefined && (readKindOf(binding) === 'table-query' ? draftIsLossy(binding) : specialIsLossy(binding));

  /**
   * Changing the table invalidates every column the form is holding — the
   * compiler resolves each one against THIS table and 422s otherwise, so
   * carrying them over would author a binding guaranteed to fail.
   */
  const pickTable = useCallback((key: string | null): void => {
    setDraft((current) => {
      const [schema = '', name = ''] = key === null || !key.includes('.') ? ['', key ?? ''] : [
        key.slice(0, key.indexOf('.')),
        key.slice(key.indexOf('.') + 1),
      ];
      return {
        ...current,
        schema,
        table: name,
        measureColumn: '',
        groupBy: [],
        bucketColumn: '',
        windowColumn: '',
        select: [],
        orderByColumn: '',
        filters: [],
      };
    });
    // A cohort's first date and link, and a funnel's columns, are this table's: picked again.
    setCohort((current) => ({ ...current, first: '', returnsTable: '', link: '', returnsDate: '' }));
    setFunnel((current) => ({ ...emptyFunnel(), by: current.by, follows: current.follows }));
  }, []);

  const patch = useCallback((next: Partial<BindingDraft>): void => {
    setDraft((current) => ({ ...current, ...next }));
  }, []);

  const setGroupAt = useCallback((index: number, column: string): void => {
    setDraft((current) => {
      const max = controlsFor(current.shape).groupBy.max;
      const next = Array.from({ length: max }, (_unused, slot) => current.groupBy[slot] ?? '');
      next[index] = column;
      return { ...current, groupBy: next };
    });
  }, []);

  const setRoleAt = useCallback((index: number, column: string): void => {
    setDraft((current) => {
      // Rebuild the whole slot array, not a splice: a positional projection is
      // read by INDEX, so a shorter array would shift every later role.
      const next = rolesFor(current.shape).map((_role, slot) => current.select[slot] ?? '');
      next[index] = column;
      return { ...current, select: next };
    });
  }, []);

  const toggleColumn = useCallback((column: string, checked: boolean): void => {
    setDraft((current) => ({
      ...current,
      select: checked
        ? [...current.select, column]
        : current.select.filter((entry) => entry !== column),
    }));
  }, []);

  const patchFilter = useCallback((index: number, next: Partial<DraftFilter>): void => {
    setDraft((current) => ({
      ...current,
      filters: current.filters.map((filter, slot) => (slot === index ? { ...filter, ...next } : filter)),
    }));
  }, []);

  const handleSave = useCallback((): void => {
    if (!built.ok) {
      setAttempted(true);
      return;
    }
    onSave(built.descriptor);
    onClose();
  }, [built, onSave, onClose]);

  const title = t('builder.binding.title', 'Data source');

  /* ------------------------------------------------------------- gates */

  let gate: ReactNode = null;
  if (shapes.length === 0) {
    gate = (
      <Alert
        tone="info"
        title={t('builder.binding.unbindableTitle', 'This widget can’t query data yet')}
        body={t(
          'builder.binding.unbindableBody',
          'It shows the shape of data the query engine doesn’t build yet, so it renders its own sample content.',
        )}
      />
    );
  } else if (typeof connectionId !== 'string' || connectionId === '') {
    gate = (
      <Alert
        tone="warn"
        title={t('builder.binding.noConnectionTitle', 'This page has no database connection')}
        body={t(
          'builder.binding.noConnectionBody',
          'Widgets can only be bound on a page that belongs to a connection.',
        )}
      />
    );
  } else if (schemaQuery.isPending) {
    gate = (
      <div className="flex items-center gap-2 py-6 text-body-sm text-fg-muted">
        <Spinner label={t('builder.binding.loadingSchema', 'Loading tables…')} />
        {t('builder.binding.loadingSchema', 'Loading tables…')}
      </div>
    );
  } else if (schemaQuery.isError || tables.length === 0) {
    gate = (
      <Alert
        tone="warn"
        role="alert"
        title={t('builder.binding.noSnapshotTitle', 'No schema snapshot for this connection')}
        body={t(
          'builder.binding.noSnapshotBody',
          'Tables and columns come from the connection’s last introspection. Run introspection in Studio, then reopen this editor.',
        )}
      />
    );
  }

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="lg"
    >
      <ModalHeader
        icon={<Database className="size-5" aria-hidden="true" />}
        title={title}
        subtitle={widgetName}
        closeLabel={t('common.close', 'Close')}
      />
      <ModalBody>
        {gate ?? (
          <div className="flex max-h-[60vh] flex-col gap-6 overflow-y-auto">
            {lossy ? (
              <Alert
                tone="warn"
                title={t('builder.binding.lossyTitle', 'This query is more advanced than the editor')}
                body={
                  readKindOf(binding) === 'table-query'
                    ? t(
                        'builder.binding.lossyBody',
                        'Parts of it — extra measures, sorts or page-filter links — aren’t shown here and will be dropped if you save.',
                      )
                    : t('builder.binding.lossyPeriodBody', 'Its fixed period isn’t shown here and will be dropped if you save.')
                }
              />
            ) : null}

            <Section title={t('builder.binding.sectionSource', 'Source')}>
              {kinds.length > 1 ? (
                <FormField label={t('builder.binding.readKind', 'What it reads')}>
                  <Select
                    value={kind}
                    onChange={(event) => {
                      setKind(event.target.value as ReadKind);
                      setAttempted(false);
                    }}
                  >
                    {kinds.map((one) => (
                      <option key={one} value={one}>
                        {READ_KIND_LABEL[one]()}
                      </option>
                    ))}
                  </Select>
                </FormField>
              ) : null}
              <FormField
                label={t('builder.binding.table', 'Table or view')}
                {...(showIssue('table')
                  ? { error: t('builder.binding.tableRequired', 'Pick a table to query.') }
                  : {})}
              >
                <Combobox
                  mono
                  options={tables.map((table) => ({
                    value: tableKeyOf(table),
                    label: tableKeyOf(table),
                  }))}
                  value={currentKey === '' ? null : currentKey}
                  onValueChange={pickTable}
                  placeholder={t('builder.binding.tablePlaceholder', 'Search tables…')}
                  emptyText={t('builder.binding.tableEmpty', 'No matching table.')}
                />
              </FormField>

              {kind === 'table-query' && shapes.length > 1 ? (
                <FormField
                  // `shapeLabel`, not `shape` — the locale bundles are NESTED
                  // JSON, so a string at `builder.binding.shape` and the object
                  // `builder.binding.shape.*` below cannot both exist.
                  label={t('builder.binding.shapeLabel', 'What this widget shows')}
                  helper={t(
                    'builder.binding.shapeHelper',
                    'Changing this changes which query controls apply.',
                  )}
                >
                  <Select
                    value={draft.shape}
                    onChange={(event) => {
                      setDraft((current) => withShape(current, event.target.value as CompilableDataShape));
                    }}
                  >
                    {shapes.map((shape) => (
                      <option key={shape} value={shape}>
                        {SHAPE_LABEL[shape]()}
                      </option>
                    ))}
                  </Select>
                </FormField>
              ) : null}
            </Section>

            {kind === 'cohort' ? (
              <CohortForm tables={tables} source={currentTable} draft={cohort} onChange={(next) => setCohort((current) => ({ ...current, ...next }))} issue={showIssue} />
            ) : null}
            {kind === 'funnel' ? (
              <FunnelForm source={currentTable} enums={enums} draft={funnel} onChange={(next) => setFunnel((current) => ({ ...current, ...next }))} issue={showIssue} />
            ) : null}

            {kind !== 'table-query' ? null : (
              <>
            {controls.measure ? (
              <Section title={t('builder.binding.sectionMeasure', 'Measure')}>
                <FormField label={t('builder.binding.measureFn', 'Calculate')}>
                  <Select
                    value={draft.measureFn}
                    onChange={(event) => patch({ measureFn: event.target.value as MeasureFn })}
                  >
                    {MEASURE_FNS.map((fn) => (
                      <option key={fn} value={fn}>
                        {MEASURE_LABEL[fn]()}
                      </option>
                    ))}
                  </Select>
                </FormField>
                {draft.measureFn === 'count' ? null : (
                  <ColumnPicker
                    label={t('builder.binding.measureColumn', 'Of column')}
                    columns={draft.measureFn === 'count_distinct' ? columns : numericColumns}
                    value={draft.measureColumn}
                    onChange={(next) => patch({ measureColumn: next })}
                    blankLabel={t('builder.binding.columnPlaceholder', 'Choose a column…')}
                    {...(showIssue('measureColumn')
                      ? {
                          error: t(
                            'builder.binding.measureColumnRequired',
                            'This calculation needs a column.',
                          ),
                        }
                      : {})}
                  />
                )}
              </Section>
            ) : null}

            {controls.groupBy.max > 0 ? (
              <Section title={t('builder.binding.sectionBreakdown', 'Breakdown')}>
                {Array.from({ length: controls.groupBy.max }, (_unused, index) => (
                  <ColumnPicker
                    key={index}
                    label={
                      controls.groupBy.max === 1
                        ? t('builder.binding.groupBy', 'Group by')
                        : index === 0
                          ? t('builder.binding.groupByRows', 'Rows')
                          : t('builder.binding.groupByColumns', 'Columns')
                    }
                    columns={columns}
                    value={draft.groupBy[index] ?? ''}
                    onChange={(next) => setGroupAt(index, next)}
                    blankLabel={
                      index < controls.groupBy.min
                        ? t('builder.binding.columnPlaceholder', 'Choose a column…')
                        : t('builder.binding.columnNone', 'None')
                    }
                    {...(showIssue('groupBy') && index < controls.groupBy.min
                      ? { error: t('builder.binding.groupByRequired', 'This view needs a breakdown column.') }
                      : {})}
                  />
                ))}
              </Section>
            ) : null}

            {controls.bucket ? (
              <Section title={t('builder.binding.sectionTime', 'Time axis')}>
                <ColumnPicker
                  label={t('builder.binding.bucketColumn', 'Date column')}
                  columns={temporalColumns}
                  value={draft.bucketColumn}
                  onChange={(next) => patch({ bucketColumn: next })}
                  blankLabel={t('builder.binding.columnPlaceholder', 'Choose a column…')}
                  {...(temporalColumns.length === 0 && currentTable !== undefined
                    ? {
                        helper: t(
                          'builder.binding.noDateColumns',
                          'This table has no date or timestamp column.',
                        ),
                      }
                    : {})}
                  {...(showIssue('bucket')
                    ? { error: t('builder.binding.bucketRequired', 'Pick the column that carries the date.') }
                    : {})}
                />
                <FormField label={t('builder.binding.bucketUnit', 'Group time by')}>
                  <Select
                    value={draft.bucketUnit}
                    onChange={(event) =>
                      patch({ bucketUnit: event.target.value as BindingDraft['bucketUnit'] })
                    }
                  >
                    {BUCKET_UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {BUCKET_UNIT_LABEL[unit]()}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </Section>
            ) : null}

            {controls.window === 'off' ? null : (
              <Section title={t('builder.binding.sectionWindow', 'Period')}>
                <ColumnPicker
                  label={t('builder.binding.windowColumn', 'Date column')}
                  columns={temporalColumns}
                  value={draft.windowColumn}
                  onChange={(next) => patch({ windowColumn: next })}
                  blankLabel={
                    controls.window === 'required'
                      ? t('builder.binding.columnPlaceholder', 'Choose a column…')
                      : t('builder.binding.windowNone', 'All time')
                  }
                  {...(showIssue('window')
                    ? {
                        error: t(
                          'builder.binding.windowRequired',
                          'Comparing to the previous period needs a date column.',
                        ),
                      }
                    : {})}
                />
                {draft.windowColumn === '' ? null : (
                  <div className="flex flex-wrap items-end gap-3">
                    <FormField label={t('builder.binding.windowLast', 'Last')} className="w-32">
                      <NumberStepper
                        value={draft.windowLast}
                        min={1}
                        step={1}
                        incrementLabel={t('builder.inspector.increment', 'Increase')}
                        decrementLabel={t('builder.inspector.decrement', 'Decrease')}
                        onValueChange={(next) => patch({ windowLast: next ?? 1 })}
                      />
                    </FormField>
                    <FormField
                      // `windowUnitLabel` for the same nesting reason as
                      // `shapeLabel` above (`builder.binding.windowUnit.*`).
                      label={t('builder.binding.windowUnitLabel', 'Unit')}
                      className="min-w-40 flex-1"
                    >
                      <Select
                        value={draft.windowUnit}
                        onChange={(event) =>
                          patch({ windowUnit: event.target.value as BindingDraft['windowUnit'] })
                        }
                      >
                        {BUCKET_UNITS.map((unit) => (
                          <option key={unit} value={unit}>
                            {WINDOW_UNIT_LABEL[unit]()}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  </div>
                )}
              </Section>
            )}

            {controls.select === 'none' ? null : (
              <Section title={t('builder.binding.sectionColumns', 'Columns')}>
                {controls.select === 'one' ? (
                  <ColumnPicker
                    label={t('builder.binding.valueColumn', 'Value column')}
                    columns={numericColumns}
                    value={draft.select[0] ?? ''}
                    onChange={(next) => patch({ select: next === '' ? [] : [next] })}
                    blankLabel={t('builder.binding.columnPlaceholder', 'Choose a column…')}
                    {...(showIssue('select')
                      ? { error: t('builder.binding.valueColumnRequired', 'Pick the column to measure.') }
                      : {})}
                  />
                ) : controls.select === 'roles' ? (
                  <>
                    {rolesFor(draft.shape).map((role, index) => (
                      <ColumnPicker
                        key={role.key}
                        label={SELECT_ROLE_LABEL[role.key]()}
                        columns={columnsForRole(role.kind, {
                          all: columns,
                          temporal: temporalColumns,
                          numeric: numericColumns,
                          real: realColumns,
                        })}
                        value={draft.select[index] ?? ''}
                        onChange={(next) => setRoleAt(index, next)}
                        blankLabel={
                          role.required
                            ? t('builder.binding.columnPlaceholder', 'Choose a column…')
                            : t('builder.binding.columnNone', 'None')
                        }
                      />
                    ))}
                    {showIssue('select') ? (
                      <p className="text-caption text-danger">
                        {t(
                          'builder.binding.roleColumnsRequired',
                          'Fill every required column, and leave no gaps before one you filled — these columns are read in order.',
                        )}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <fieldset className="flex flex-col gap-2">
                    <legend className="mb-2 text-body-sm text-fg-muted">
                      {t('builder.binding.selectColumns', 'Columns to show')}
                    </legend>
                    {columns.length === 0 ? (
                      <p className="text-body-sm text-fg-muted">
                        {t('builder.binding.pickTableFirst', 'Pick a table to choose its columns.')}
                      </p>
                    ) : (
                      <div className="flex max-h-56 flex-col gap-2 overflow-y-auto rounded-xl border border-border p-3">
                        {columns.map((column) => (
                          <label key={column.name} className="flex items-center gap-2 text-body-sm">
                            <Checkbox
                              checked={draft.select.includes(column.name)}
                              onCheckedChange={(next) => toggleColumn(column.name, next === true)}
                            />
                            <span className="font-mono">{column.name}</span>
                            <span className="text-caption text-fg-subtle">{column.logicalType}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {showIssue('select') ? (
                      <p className="text-caption text-danger">
                        {t('builder.binding.selectRequired', 'Choose at least one column to show.')}
                      </p>
                    ) : null}
                  </fieldset>
                )}
              </Section>
            )}

            {controls.order || controls.limit ? (
              <Section title={t('builder.binding.sectionRows', 'Rows')}>
                {controls.order ? (
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-48 flex-1">
                      <ColumnPicker
                        label={t('builder.binding.orderBy', 'Sort by')}
                        columns={columns}
                        value={draft.orderByColumn}
                        onChange={(next) => patch({ orderByColumn: next })}
                        blankLabel={t('builder.binding.orderNone', 'Database order')}
                      />
                    </div>
                    {draft.orderByColumn === '' ? null : (
                      <FormField
                        label={t('builder.binding.orderDir', 'Direction')}
                        className="min-w-40 flex-1"
                      >
                        <Select
                          value={draft.orderByDir}
                          onChange={(event) =>
                            patch({ orderByDir: event.target.value === 'asc' ? 'asc' : 'desc' })
                          }
                        >
                          <option value="desc">{t('builder.binding.orderDesc', 'Newest / highest first')}</option>
                          <option value="asc">{t('builder.binding.orderAsc', 'Oldest / lowest first')}</option>
                        </Select>
                      </FormField>
                    )}
                  </div>
                ) : null}
                {controls.limit ? (
                  <FormField
                    label={t('builder.binding.limit', 'Most rows to fetch')}
                    className="w-40"
                  >
                    <NumberStepper
                      value={draft.limit}
                      min={1}
                      max={1000}
                      step={1}
                      incrementLabel={t('builder.inspector.increment', 'Increase')}
                      decrementLabel={t('builder.inspector.decrement', 'Decrease')}
                      onValueChange={(next) => patch({ limit: next ?? 1 })}
                    />
                  </FormField>
                ) : null}
              </Section>
            ) : null}

            <Section title={t('builder.binding.sectionFilters', 'Filters')}>
              {draft.filters.length === 0 ? (
                <p className="text-body-sm text-fg-muted">
                  {t('builder.binding.noFilters', 'No filters — every row in the table is counted.')}
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {draft.filters.map((filter, index) => (
                    // Filter rows have no stable identity of their own; the index
                    // IS the identity here, and rows are only ever appended or
                    // removed as a whole.
                    <li key={index} className="flex flex-wrap items-end gap-2">
                      <div className="min-w-40 flex-1">
                        <ColumnPicker
                          label={t('builder.binding.filterColumn', 'Column')}
                          columns={columns}
                          value={filter.column}
                          onChange={(next) =>
                            patchFilter(index, {
                              column: next,
                              kind: valueKindOfColumn(columns.find((column) => column.name === next)),
                            })
                          }
                          blankLabel={t('builder.binding.columnPlaceholder', 'Choose a column…')}
                          {...(showIssue('filters') && filter.column === ''
                            ? { error: t('builder.binding.filterColumnRequired', 'Pick a column.') }
                            : {})}
                        />
                      </div>
                      <FormField
                        label={t('builder.binding.filterOp', 'Condition')}
                        className="min-w-36 flex-1"
                      >
                        <Select
                          value={filter.op}
                          onChange={(event) => patchFilter(index, { op: event.target.value as FilterOp })}
                        >
                          {FILTER_OPS.map((op) => (
                            <option key={op} value={op}>
                              {FILTER_OP_LABEL[op]()}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                      {opTakesValue(filter.op) ? (
                        <FormField
                          label={t('builder.binding.filterValue', 'Value')}
                          className="min-w-40 flex-1"
                          {...(filter.op === 'in' || filter.op === 'between'
                            ? { helper: t('builder.binding.filterListHelper', 'Separate values with commas.') }
                            : {})}
                        >
                          <Input
                            value={filter.value}
                            onChange={(event) => patchFilter(index, { value: event.target.value })}
                          />
                        </FormField>
                      ) : null}
                      <IconButton
                        size="md"
                        variant="ghost"
                        className="text-danger hover:text-danger"
                        label={t('builder.binding.removeFilter', 'Remove filter')}
                        onClick={() =>
                          patch({ filters: draft.filters.filter((_unused, slot) => slot !== index) })
                        }
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              )}
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  iconLeft={<Plus className="size-4" aria-hidden="true" />}
                  disabled={columns.length === 0 || draft.filters.length >= 16}
                  onClick={() =>
                    patch({
                      filters: [...draft.filters, { column: '', op: 'eq', value: '', kind: 'text' }],
                    })
                  }
                >
                  {t('builder.binding.addFilter', 'Add filter')}
                </Button>
              </div>
            </Section>

              </>
            )}

            {attempted && !built.ok ? (
              <Alert
                tone="danger"
                role="alert"
                title={t('builder.binding.incompleteTitle', 'This query isn’t finished')}
                body={t(
                  'builder.binding.incompleteBody',
                  'Fill in the highlighted fields — a half-written query would fail on the live dashboard.',
                )}
              />
            ) : null}
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        {binding === undefined ? null : (
          <Button
            variant="ghost"
            size="sm"
            className="me-auto text-danger hover:text-danger"
            onClick={() => {
              onClear();
              onClose();
            }}
          >
            {t('builder.binding.remove', 'Remove data source')}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('common.cancel', 'Cancel')}
        </Button>
        {gate === null ? (
          <Button variant="primary" size="sm" onClick={handleSave}>
            {t('builder.binding.save', 'Use this query')}
          </Button>
        ) : null}
      </ModalFooter>
    </Modal>
  );
}
