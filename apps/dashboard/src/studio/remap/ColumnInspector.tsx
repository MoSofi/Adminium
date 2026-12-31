// SPDX-License-Identifier: MIT
/**
 * Right-pane inspector for a selected column: label override, logical type
 * (read-only — see note), semantic override over the engine SEMANTIC_TAGS
 * with classifier confidence, PII masking toggle, and the enum semantics
 * editor (workflow vs category + per-value label/tone map) when the column
 * is an enum (`column.*` ops).
 *
 * Logical type: adapters map native types onto the closed LOGICAL_TYPES set
 * at introspection time; the v1 override vocabulary has no
 * `column.logicalType` op, so the select renders disabled with the
 * "inferred: X" hint instead of staging an op the server would reject.
 */
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LOGICAL_TYPES, SEMANTIC_TAGS } from '@adminium/engine';
import { Badge, Button, FormField, Input, MonoText, SegmentedControl, Select, Switch, Tag, Textarea } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { optionListsQuery } from '../lists/optionListsApi.js';
import {
  columnDisplayLabel,
  enumValuesFor,
  tableById,
  tableDisplayLabel,
  titleCase,
  type EffectiveColumn,
  type EffectiveModel,
  type EffectiveTable,
  type StampRule,
} from './model.js';
import type { ShapeRule } from './api.js';
import { labelText, type LabelText } from './overrides.js';
import { useLabelLocale } from './useLabelLocale.js';
import { overrideKey, type RemapBuffer } from './useRemapBuffer.js';

/** Tone vocabulary shared with the grid enum chips (widgets column-spec). */
export const ENUM_TONES = ['neutral', 'accent', 'pos', 'warn', 'danger', 'info'] as const;

/** Columns whose bounds are numbers rather than lengths. */
const NUMERIC: ReadonlySet<string> = new Set(['integer', 'bigint', 'decimal', 'float']);

export interface ColumnInspectorProps {
  model: EffectiveModel;
  table: EffectiveTable;
  column: EffectiveColumn;
  buffer: RemapBuffer;
  fieldError?: string | undefined;
  /** The rules an add-on's shape set on this connection, still as it set them. */
  shapeRules?: readonly ShapeRule[] | undefined;
}

/** Where a column's answers come from. */
type OptionsSource = 'any' | 'values' | 'list';

/** One inline answer as the store keeps it: its label one string, or one per locale. */
type OptionItem = { value: string; label?: LabelText; tone?: string; description?: string };

/** What switching a shape's rule off stops guaranteeing, in words. */
function guaranteeText(rule: ShapeRule): string {
  switch (rule.guarantee) {
    case 'numbers':
      return t('studio:remap.rules.shape.numbers', 'Numbers may repeat or skip.');
    case 'totals':
      return t('studio:remap.rules.shape.totals', 'Totals will be whatever is typed.');
    case 'edits':
      return t('studio:remap.rules.shape.edits', 'Sent invoices can be edited.');
    default:
      return t('studio:remap.rules.shape.kept', '{addOn} will stop filling this in.', { addOn: rule.addOnName });
  }
}

/**
 * The columns a stored price rule makes Adminium's own, each with its table:
 * every reduction, who gave one by hand, whether the customer was proved, the
 * links a typed code fills, a refund's amount and tax.
 */
export function priceRuleWrites(orderTable: string, rule: Record<string, unknown>): { table: string; column: string }[] {
  const out: { table: string; column: string }[] = [];
  const add = (table: unknown, column: unknown) => {
    if (typeof table === 'string' && typeof column === 'string') out.push({ table, column });
  };
  const part = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {});
  const order = part(rule['order']);
  add(orderTable, order['discount']);
  add(orderTable, part(order['staff'])['by']);
  add(orderTable, part(order['customer'])['proved']);
  for (const line of Array.isArray(rule['lines']) ? rule['lines'] : []) add('self' in part(line) ? orderTable : part(line)['table'], part(line)['discount']);
  const codes = part(rule['codes']);
  add(codes['table'], codes['code']);
  add(codes['table'], codes['voucher']);
  const refunds = part(rule['refunds']);
  add(refunds['table'], refunds['amount']);
  add(refunds['table'], refunds['tax']);
  return out;
}

/** The column a bound is held against: of this row, or of the row a link of it points at. */
function boundColumn(bound: { column: string; via?: string }): string {
  return bound.via === undefined ? bound.column : `${bound.via} → ${bound.column}`;
}

export function ColumnInspector({ model, table, column, buffer, fieldError, shapeRules = [] }: ColumnInspectorProps) {
  /*
   * A RULE A SHAPE SET is the operator's to change (it is stored like any app
   * rule), but it keeps a promise the add-on makes — an unbroken series of
   * numbers, totals that add up, a sent document that stays as it was sent.
   * So it says whose it is, and switching it off asks first, naming the
   * promise. Once changed it is the operator's, and loses the label.
   */
  const [confirming, setConfirming] = useState<string | null>(null);
  useEffect(() => setConfirming(null), [table.id, column.name]);
  const shapeRuleOf = (op: string, columnName: string | null): ShapeRule | undefined =>
    shapeRules.find((rule) => rule.tableName === table.id && rule.op === op && rule.columnName === columnName);
  /*
   * The workspace's lists, for the picker below. It is a cached, shared query
   * (`optionListsQuery` owns its options), so opening ten columns in a row
   * reads it once — and a reader who cannot see it gets a picker that says so
   * rather than an inspector that fails to render.
   */
  const optionLists = useQuery(optionListsQuery());
  /*
   * The answer source the admin picked, until they leave this column. Null
   * means "whatever the rule says" — see `storedSource` below.
   */
  const [pickedSource, setPickedSource] = useState<OptionsSource | null>(null);
  useEffect(() => setPickedSource(null), [table.id, column.name]);
  const target = { tableName: table.id, columnName: column.name } as const;
  const labelKey = overrideKey({ op: 'column.label', ...target, value: { label: '' } });
  const semanticKey = overrideKey({ op: 'column.semanticType', ...target, value: { semanticType: '' } });
  const piiKey = overrideKey({ op: 'column.pii', ...target, value: { masked: true } });
  const enumKey = overrideKey({ op: 'column.enumLabels', ...target, value: { labels: {} } });

  const labelEntry = buffer.get(labelKey);
  // A label the app installed in every language reads as this person's; typing replaces it.
  const labelLocale = useLabelLocale();
  const stagedLabel =
    labelEntry !== null && labelEntry.item.op === 'column.label' ? labelText(labelEntry.item.value.label, labelLocale) : null;

  const semanticEntry = buffer.get(semanticKey);
  const stagedSemantic =
    semanticEntry !== null && semanticEntry.item.op === 'column.semanticType'
      ? semanticEntry.item.value
      : null;

  const piiEntry = buffer.get(piiKey);
  const stagedPii = piiEntry !== null && piiEntry.item.op === 'column.pii' ? piiEntry.item.value : null;

  const enumEntry = buffer.get(enumKey);
  const stagedEnum =
    enumEntry !== null && enumEntry.item.op === 'column.enumLabels' ? enumEntry.item.value : null;

  const semantics = column.semantics;
  const inferredTag = semantics?.primary ?? 'plain';
  const confidencePct = semantics === null ? null : Math.round(semantics.confidence * 100);
  const piiKind = semantics?.flags.pii ?? null;
  const masked = stagedPii?.masked ?? column.masked ?? semantics?.flags.maskedByDefault === true;

  const enumValues = enumValuesFor(model, column);
  const isEnum = enumValues.length > 0;

  const stagePii = (nextMasked: boolean) => {
    buffer.stage({
      op: 'column.pii',
      ...target,
      value: { masked: nextMasked, ...(piiKind === null ? {} : { kind: piiKind }) },
    });
  };

  // A value's label an app installed in every language reads as this person's;
  // typing replaces that value's label only, and the others keep theirs.
  const enumLabels: Record<string, LabelText> = stagedEnum?.labels ?? column.enumLabels ?? {};
  const enumTones = stagedEnum?.tones ?? column.enumTones ?? {};

  const stageEnum = (labels: Record<string, LabelText>, tones: Record<string, string>) => {
    if (Object.keys(labels).length === 0 && Object.keys(tones).length === 0) {
      buffer.drop(enumKey);
      return;
    }
    buffer.stage({
      op: 'column.enumLabels',
      ...target,
      value: { labels, ...(Object.keys(tones).length === 0 ? {} : { tones }) },
    });
  };

  const currentEnumSemantic = stagedSemantic?.semanticType ?? inferredTag;

  /*
   * ─── The four column rules (plan 50 phase C) ──────────────────────────────
   *
   * Staged through the SAME buffer as every other op, so one Save writes the
   * whole document and a rule can be taken back the way a label can. Each
   * reads "what is staged, else what the server resolved", which is what makes
   * an edit visible before it is saved.
   */
  const fillKey = overrideKey({ op: 'column.default', ...target, value: { kind: 'now' } });
  const optionsKey = overrideKey({ op: 'column.options', ...target, value: { values: [] } });
  const requiredKey = overrideKey({ op: 'column.required', ...target, value: { required: true } });
  const validationKey = overrideKey({ op: 'column.validation', ...target, value: {} });

  const fillEntry = buffer.get(fillKey);
  const fill =
    fillEntry !== null && fillEntry.item.op === 'column.default' ? fillEntry.item.value : column.fill;
  const requiredEntry = buffer.get(requiredKey);
  const required =
    requiredEntry !== null && requiredEntry.item.op === 'column.required'
      ? true
      : requiredEntry === null && column.requiredByRule === true;
  const optionsEntry = buffer.get(optionsKey);
  const options =
    optionsEntry !== null && optionsEntry.item.op === 'column.options'
      ? optionsEntry.item.value
      : column.options;
  const optionsText =
    options !== undefined && 'values' in options
      ? options.values.map((option) => option.value).join('\n')
      : '';
  /*
   * The columns Adminium decides — a copied price, a running number, a code.
   * An app installs them; here they are said, and can be taken away.
   */
  const copyKey = overrideKey({ op: 'column.copy', ...target, value: { via: '', from: '' } });
  const sequenceKey = overrideKey({ op: 'column.sequence', ...target, value: {} });
  const codeKey = overrideKey({ op: 'column.code', ...target, value: { length: 4 } });
  const rollupKey = overrideKey({ op: 'column.rollup', ...target, value: { from: '', via: '', sum: '' } });
  const venueLocalKey = overrideKey({ op: 'column.venueLocal', ...target, value: { venueLocal: true } });
  const stampKey = overrideKey({ op: 'column.stamp', ...target, value: { set: 'now', on: 'create' } });
  const formulaKey = overrideKey({ op: 'column.formula', ...target, value: { formula: 0 } });
  const formatKey = overrideKey({ op: 'column.format', ...target, value: {} });
  const scaleKey = overrideKey({ op: 'column.scale', ...target, value: { scale: 2 } });
  const normalizeKey = overrideKey({ op: 'column.normalize', ...target, value: { normalize: 'trim' } });
  const boundsKey = overrideKey({ op: 'column.bounds', ...target, value: {} });
  const venueLocal = buffer.get(venueLocalKey)?.item.op === 'column.venueLocal';
  // The buffer's baseline is every stored row, so no entry is no rule — and
  // one dropped in this session is gone until it is saved or reverted.
  const decidedOf = <T,>(key: string, op: string): T | undefined => {
    const entry = buffer.get(key);
    return entry !== null && entry.item.op === op ? (entry.item.value as T) : undefined;
  };
  const copy = decidedOf<NonNullable<EffectiveColumn['copy']>>(copyKey, 'column.copy');
  const sequence = decidedOf<NonNullable<EffectiveColumn['sequence']>>(sequenceKey, 'column.sequence');
  const code = decidedOf<NonNullable<EffectiveColumn['code']>>(codeKey, 'column.code');
  const rollup = decidedOf<NonNullable<EffectiveColumn['rollup']>>(rollupKey, 'column.rollup');
  const stamp = decidedOf<StampRule>(stampKey, 'column.stamp');
  const formula = decidedOf<{ formula: unknown }>(formulaKey, 'column.formula');
  const format = decidedOf<{ from: string; prefix?: string; prefixSetting?: Record<string, string>; pad?: number }>(formatKey, 'column.format');
  const scale = decidedOf<{ scale: number | 'currency' }>(scaleKey, 'column.scale');
  const normalize = decidedOf<{ normalize: 'trim' | 'email' }>(normalizeKey, 'column.normalize');
  const bounds = decidedOf<{ notAfter?: 'today' | { column: string; via?: string; days?: number }; notBefore?: 'now' | { column: string; via?: string } }>(boundsKey, 'column.bounds');
  // A document's states, shown on the column they move.
  const statesKey = overrideKey({ op: 'table.states', tableName: table.id, value: {} });
  const statesEntry = buffer.get(statesKey);
  const states =
    statesEntry !== null && statesEntry.item.op === 'table.states' && statesEntry.item.value['column'] === column.name
      ? (statesEntry.item.value as { lock?: { when?: string[] } })
      : undefined;
  // A price rule (an add-on lowering what an order costs) writes columns of its order table and of the tables under it: shown on
  // each such column, with the table whose rule it is. The rule is the table's, so it is not removed from here.
  const pricedBy = model.tables.find((order) => {
    const entry = buffer.get(overrideKey({ op: 'table.adjust', tableName: order.id, value: {} }));
    return entry !== null && entry.item.op === 'table.adjust' && priceRuleWrites(order.id, entry.item.value).some((one) => one.table === table.id && one.column === column.name);
  });
  /** What a stamp writes, in words. */
  const stampWhat = (set: StampRule['set']): string => {
    if (typeof set === 'object') {
      if ('byOrigin' in set) {
        return set.byOrigin.staff === undefined
          ? t('studio:remap.rules.decided.stampByOriginOwn', '“{public}” from the public side, and what staff choose from staff', {
              public: set.byOrigin.public,
            })
          : t('studio:remap.rules.decided.stampByOrigin', '“{public}” from the public side, “{staff}” from staff', {
              public: set.byOrigin.public,
              staff: set.byOrigin.staff,
            });
      }
      if ('copy' in set) return t('studio:remap.rules.decided.stampCopy', 'the value of {column}', { column: set.copy });
      if ('claim' in set) return t('studio:remap.rules.decided.stampClaim', 'the signed-in person’s {column}', { column: set.claim });
      if ('proved' in set) return t('studio:remap.rules.decided.stampProved', 'whether {column} is a signed-in, proved person', { column: set.proved });
      if ('addDays' in set) {
        return typeof set.addDays.days === 'number'
          ? t('studio:remap.rules.decided.stampAddDays', '{date} plus {days} days', { date: set.addDays.date, days: set.addDays.days })
          : t('studio:remap.rules.decided.stampAddDaysColumn', '{date} plus the days {column} gives', { date: set.addDays.date, column: set.addDays.days });
      }
      if ('addWorkingDays' in set) {
        return t('studio:remap.rules.decided.stampAddWorkingDays', '{from} plus {days} working days', { from: set.addWorkingDays.from, days: set.addWorkingDays.days });
      }
      return t('studio:remap.rules.decided.stampHashOf', 'a fingerprint of the row');
    }
    return set === 'now'
      ? t('studio:remap.rules.decided.stampNow', 'the time')
      : set === 'today'
        ? t('studio:remap.rules.decided.stampToday', 'the date')
        : set === 'user-name'
          ? t('studio:remap.rules.decided.stampUserName', 'the name of whoever does it')
          : t('studio:remap.rules.decided.stampUserId', 'the id of whoever does it');
  };
  /** When a stamp is written, in words: each of its moments. */
  const stampWhen = (rule: StampRule): string =>
    (Array.isArray(rule.on) ? rule.on : [rule.on])
      .map((on) =>
        on === 'create'
          ? t('studio:remap.rules.decided.stampCreate', 'Set to {what} when the row is created', { what: stampWhat(rule.set) })
          : 'filled' in on
            ? t('studio:remap.rules.decided.stampFilled', 'Set to {what} when {column} is first filled', { what: stampWhat(rule.set), column: on.column })
            : t('studio:remap.rules.decided.stampChange', 'Set to {what} when {column} becomes {values}', {
                what: stampWhat(rule.set),
                column: on.column,
                values: on.values.map(String).join(', '),
              }),
      )
      .join('; ');
  /** The columns a formula reads, in the order it names them. */
  const formulaReads = (expr: unknown): string[] => {
    const out: string[] = [];
    const walk = (node: unknown): void => {
      if (typeof node === 'string') {
        if (!out.includes(node)) out.push(node);
      } else if (Array.isArray(node)) node.forEach(walk);
      else if (typeof node === 'object' && node !== null) Object.values(node).forEach(walk);
    };
    walk(expr);
    return out;
  };
  /** A child table by its display name, else its own. */
  const tableName = (id: string) => {
    const found = tableById(model, id);
    return found === undefined ? id : tableDisplayLabel(found);
  };

  const validationEntry = buffer.get(validationKey);
  const validation =
    (validationEntry !== null && validationEntry.item.op === 'column.validation'
      ? validationEntry.item.value
      : column.validation) ?? {};

  /**
   * What already fills this column without a rule, said where the rule
   * that would switch it off is — otherwise "Leave it to the database" reads
   * as "nothing happens", which for a `created_at` is untrue.
   *
   * Derived from the same three facts the server derives it from — the
   * semantic tag, the logical type and the absence of a database default — so
   * the two cannot disagree about a column that is already handled.
   */
  const implicitlyFilled =
    column.default === null &&
    !column.isGenerated &&
    ((['created-at', 'updated-at'].includes(inferredTag) &&
      ['date', 'time', 'timestamp', 'timestamptz'].includes(column.logicalType)) ||
      (column.isPrimaryKey && column.logicalType === 'uuid'));
  const fillHelper =
    fill === undefined && implicitlyFilled
      ? t('studio:remap.rules.fillImplicit', 'Adminium fills this in automatically.')
      : null;

  const stageFill = (kind: string, extra: Record<string, unknown> = {}): void => {
    if (kind === '') {
      buffer.drop(fillKey);
      return;
    }
    buffer.stage({
      op: 'column.default',
      ...target,
      value: { ...(fill?.kind === kind ? fill : {}), kind, ...extra } as never,
    });
  };

  const stageRequired = (next: boolean): void => {
    // "Not required" is the ABSENCE of the row, never a row saying false: the
    // column's own NOT NULL is the database's to state, not an override's.
    if (next) buffer.stage({ op: 'column.required', ...target, value: { required: true } });
    else buffer.drop(requiredKey);
  };

  /**
   * Where this column's answers come from: nowhere, a list of values typed
   * here, or a named list. Three states rather than two, because "a list I
   * name" and "values I type" store different things and a single textarea
   * could say only one of them.
   *
   * The CHOICE is remembered separately from the rule, because choosing
   * "these values" stores nothing until values are typed: derived from the
   * rule alone, the picker would snap back to "Anything" the moment it was
   * moved, and the box to type in would never appear.
   */
  const storedSource: OptionsSource =
    options === undefined ? 'any' : 'values' in options ? 'values' : 'list';
  const optionsSource = pickedSource ?? storedSource;
  const namedList = options !== undefined && 'list' in options ? options.list : null;

  const stageOptionsSource = (next: OptionsSource): void => {
    setPickedSource(next);
    if (next === 'any') {
      buffer.drop(optionsKey);
      return;
    }
    if (next === 'list') {
      // An unchosen list is not a rule: the picker below stages one the moment
      // a list is chosen, and until then the column accepts what it always did.
      if (namedList === null) buffer.drop(optionsKey);
      else buffer.stage({ op: 'column.options', ...target, value: { list: namedList } });
      return;
    }
    const values = options !== undefined && 'values' in options ? options.values : [];
    if (values.length === 0) buffer.drop(optionsKey);
    else buffer.stage({ op: 'column.options', ...target, value: { values } });
  };

  const stageList = (key: string): void => {
    if (key === '') {
      buffer.drop(optionsKey);
      return;
    }
    buffer.stage({ op: 'column.options', ...target, value: { list: key } });
  };

  const stageOptions = (text: string): void => {
    const values = text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
    if (values.length === 0) {
      buffer.drop(optionsKey);
      return;
    }
    // A value kept keeps its word, its tone and its detail line — every
    // language of a word an app installed included. Only the values are typed here.
    const kept = new Map<string, OptionItem>(
      (options !== undefined && 'values' in options ? options.values : []).map((item) => [item.value, item]),
    );
    buffer.stage({
      op: 'column.options',
      ...target,
      value: { values: values.map((value) => kept.get(value) ?? { value }) },
    });
  };

  const stageValidation = (patch: Record<string, string>): void => {
    const next: Record<string, unknown> = { ...validation };
    for (const [key, raw] of Object.entries(patch)) {
      if (raw === '') delete next[key];
      else next[key] = key === 'format' ? raw : Number(raw);
    }
    if (Object.keys(next).length === 0) {
      buffer.drop(validationKey);
      return;
    }
    buffer.stage({ op: 'column.validation', ...target, value: next as never });
  };

  return (
    <div className="flex flex-col gap-5" data-testid="column-inspector">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="text-section text-fg">{stagedLabel ?? columnDisplayLabel(column)}</h3>
        <MonoText className="text-[11px] text-fg-subtle">
          {table.id}.{column.name}
        </MonoText>
        <Tag mono>{column.dbType}</Tag>
        {column.nullable ? <Badge tone="neutral">{t('studio:remap.column.nullable', 'nullable')}</Badge> : null}
      </header>

      <FormField
        label={t('studio:remap.column.labelOverride', 'Display label')}
        helper={t('studio:remap.column.labelHelper', 'Inferred: {name}', { name: titleCase(column.name), })}
        {...(fieldError === undefined ? {} : { error: fieldError })}
      >
        <Input
          value={stagedLabel ?? column.label ?? ''}
          placeholder={titleCase(column.name)}
          onChange={(event) => {
            const next = event.target.value;
            if (next === '') buffer.drop(labelKey);
            else buffer.stage({ op: 'column.label', ...target, value: { label: next } });
          }}
        />
      </FormField>

      <FormField
        label={t('studio:remap.column.logicalType', 'Logical type')}
        helper={t('studio:remap.column.logicalTypeHelper', 'Inferred: {type} (from {dbType}) — mapped by the adapter; not overridable in v1.', { type: column.logicalType, dbType: column.dbType })}
        tag={<Tag mono>{column.logicalType}</Tag>}
      >
        <Select disabled value={column.logicalType} onChange={() => undefined} mono>
          {LOGICAL_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </Select>
      </FormField>

      <FormField
        label={t('studio:remap.column.semantic', 'Semantic type')}
        helper={
          semantics === null
            ? t('studio:remap.column.unclassified', 'Not classified yet.')
            : t('studio:remap.column.semanticHelper', 'Classifier: {tag} · {confidence}% confidence · source: {source}', { tag: semantics.primary, confidence: String(confidencePct), source: semantics.source })
        }
      >
        <Select
          value={stagedSemantic?.semanticType ?? ''}
          onChange={(event) => {
            const next = event.target.value;
            if (next === '') buffer.drop(semanticKey);
            else buffer.stage({ op: 'column.semanticType', ...target, value: { semanticType: next } });
          }}
        >
          <option value="">
            {t('studio:remap.column.semanticInferred', 'inferred: {tag}', { tag: inferredTag })}
          </option>
          {SEMANTIC_TAGS.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </Select>
      </FormField>

      {stagedSemantic?.semanticType === 'money' ? (
        <FormField
          label={t('studio:remap.column.currency', 'Currency')}
          helper={t('studio:remap.column.currencyHelper', 'ISO 4217 code applied to money formatting.')}
        >
          <Input
            mono
            value={stagedSemantic.currency ?? ''}
            placeholder="USD"
            onChange={(event) => {
              const currency = event.target.value.toUpperCase();
              buffer.stage({
                op: 'column.semanticType',
                ...target,
                value: { semanticType: 'money', ...(currency === '' ? {} : { currency }) },
              });
            }}
          />
        </FormField>
      ) : null}

      <label className="flex items-center justify-between gap-3">
        <span className="flex flex-col">
          <span className="flex items-center gap-1.5 text-body-sm font-medium text-fg">
            {t('studio:remap.column.pii', 'Mask by default')}
            {piiKind !== null ? <Badge tone="warn">{piiKind}</Badge> : null}
          </span>
          <span className="text-[11.5px] text-fg-muted">
            {t(
              'studio:remap.column.piiHelper',
              'Masked values render redacted; unmasking requires the data.unmask_pii permission and is audit-logged.',
            )}
          </span>
        </span>
        <Switch
          checked={masked}
          aria-label={t('studio:remap.column.pii', 'Mask by default')}
          onCheckedChange={stagePii}
        />
      </label>

      {/*
        * ─── Rules: what the WRITE PATH does ─────────────────────────────────
        *
        * Everything above this line changes what a reader sees. These four
        * change what every writer must satisfy — the create dialog, a CSV
        * import, an automation and the public API — which is why they live
        * behind the same `schema:remap` permission and say so.
        */}
      <section className="flex flex-col gap-3" data-testid="column-rules">
        <div className="flex flex-col">
          <h4 className="text-body-sm font-semibold text-fg">
            {t('studio:remap.rules.title', 'Rules')}
          </h4>
          <span className="text-[11.5px] text-fg-muted">
            {t(
              'studio:remap.rules.help',
              'These apply wherever a row is written — forms, imports, automations and the API — not just in this app.',
            )}
          </span>
        </div>

        <FormField
          label={t('studio:remap.rules.fill', 'Starts as')}
          helper={
            fillHelper === null
              ? t('studio:remap.rules.fillHelp', 'What Adminium puts here when nobody fills it in.')
              : fillHelper
          }
        >
          <Select
            value={fill?.kind ?? ''}
            onChange={(event) => stageFill(event.target.value)}
          >
            <option value="">{t('studio:remap.rules.fillDefault', 'Leave it to the database')}</option>
            <option value="now">{t('studio:remap.rules.fillNow', 'The current date and time')}</option>
            <option value="uuid">{t('studio:remap.rules.fillUuid', 'A new unique id')}</option>
            <option value="current-user">{t('studio:remap.rules.fillUser', 'Who is signed in')}</option>
            <option value="literal">{t('studio:remap.rules.fillLiteral', 'A fixed value')}</option>
            <option value="database">{t('studio:remap.rules.fillDb', 'The database fills it (a trigger)')}</option>
            <option value="none">{t('studio:remap.rules.fillNone', 'Nothing — leave it empty')}</option>
            {/* An app's fill from elsewhere is said, and kept, but not made here. */}
            {fill?.kind === 'from' ? (
              <option value="from">
                {fill.from === 'connection.currency'
                  ? t('studio:remap.rules.fillFromCurrency', 'The connection’s currency')
                  : t('studio:remap.rules.fillFromSetting', 'A setting: {setting}', {
                      setting:
                        typeof fill.from === 'object' && 'setting' in fill.from
                          ? `${fill.from.addOn}.${fill.from.setting}`
                          : typeof fill.from === 'object'
                            ? fill.from.column
                            : '',
                    })}
              </option>
            ) : null}
          </Select>
        </FormField>

        {fill?.kind === 'literal' ? (
          <FormField label={t('studio:remap.rules.fillText', 'The value')}>
            <Input
              value={fill.text ?? ''}
              onChange={(event) => stageFill('literal', { text: event.target.value })}
            />
          </FormField>
        ) : null}

        {fill?.kind === 'now' || fill?.kind === 'current-user' ? (
          <label className="flex items-center gap-2">
            <Switch
              checked={fill.onUpdate === true}
              aria-label={t('studio:remap.rules.onUpdate', 'Fill it in again on every change')}
              onCheckedChange={(next) => stageFill(fill.kind, { onUpdate: next })}
            />
            <span className="text-body-sm text-fg">
              {t('studio:remap.rules.onUpdate', 'Fill it in again on every change')}
            </span>
          </label>
        ) : null}

        <label className="flex items-start justify-between gap-3">
          <span className="flex flex-col">
            <span className="text-body-sm font-medium text-fg">
              {t('studio:remap.rules.required', 'Must be filled in')}
            </span>
            <span className="text-[11.5px] text-fg-muted">
              {column.nullable
                ? t('studio:remap.rules.requiredHelp', 'The form asks for it, and a write without it is refused.')
                : t('studio:remap.rules.requiredAlready', 'Your database already requires this column.')}
            </span>
          </span>
          <Switch
            checked={required}
            disabled={!column.nullable}
            aria-label={t('studio:remap.rules.required', 'Must be filled in')}
            onCheckedChange={stageRequired}
          />
        </label>

        {isEnum ? (
          <p className="text-[11.5px] text-fg-muted">
            {t(
              'studio:remap.rules.optionsFromDatabase',
              'Your database fixes the allowed values for this column. Change them in Design.',
            )}
          </p>
        ) : (
          <>
            <FormField
              label={t('studio:remap.rules.optionsSource', 'Allowed values')}
              helper={t(
                'studio:remap.rules.optionsSourceHelp',
                'A list is written once in Admin and used by every column that names it.',
              )}
            >
              <Select
                value={optionsSource}
                onChange={(event) => stageOptionsSource(event.target.value as OptionsSource)}
                data-testid="rules-options-source"
              >
                <option value="any">{t('studio:remap.rules.optionsAnything', 'Anything')}</option>
                <option value="values">{t('studio:remap.rules.optionsInline', 'These values')}</option>
                <option value="list">{t('studio:remap.rules.optionsList', 'A list')}</option>
              </Select>
            </FormField>
            {optionsSource === 'values' ? (
              <FormField
                label={t('studio:remap.rules.optionsValues', 'The values')}
                helper={t('studio:remap.rules.optionsHelp', 'One per line. Leave empty to accept anything.')}
              >
                <Textarea
                  rows={3}
                  value={optionsText}
                  placeholder={'new\nin_progress\ndone'}
                  onChange={(event) => stageOptions(event.target.value)}
                />
              </FormField>
            ) : null}
            {optionsSource === 'list' ? (
              <FormField
                label={t('studio:remap.rules.optionsListLabel', 'List')}
                helper={
                  optionLists.isError
                    ? t('studio:remap.rules.optionsListUnavailable', 'The lists could not be read.')
                    : t('studio:remap.rules.optionsListHelp', 'Edit the lists themselves in Admin \u2192 Lists.')
                }
              >
                <Select
                  value={namedList ?? ''}
                  onChange={(event) => stageList(event.target.value)}
                  data-testid="rules-options-list"
                >
                  <option value="">{t('studio:remap.rules.optionsPickList', 'Choose a list\u2026')}</option>
                  {(optionLists.data ?? []).map((list) => (
                    <option key={list.key} value={list.key}>
                      {list.name}
                    </option>
                  ))}
                  {/* A rule can name a list this workspace no longer has — a
                      project file brought it, or somebody deleted it. Keeping
                      the key in the picker says so, rather than silently
                      showing "Choose a list…" over a rule that still exists. */}
                  {namedList !== null && !(optionLists.data ?? []).some((list) => list.key === namedList) ? (
                    <option value={namedList}>
                      {t('studio:remap.rules.optionsMissingList', '{key} (not on this server)', { key: namedList })}
                    </option>
                  ) : null}
                </Select>
              </FormField>
            ) : null}
          </>
        )}

        <div className="grid grid-cols-2 gap-2">
          <FormField label={t('studio:remap.rules.format', 'Format')}>
            <Select value={validation.format ?? ''} onChange={(event) => stageValidation({ format: event.target.value })}>
              <option value="">{t('studio:remap.rules.formatAny', 'Anything')}</option>
              <option value="email">{t('studio:remap.rules.formatEmail', 'An email address')}</option>
              <option value="url">{t('studio:remap.rules.formatUrl', 'A web address')}</option>
              <option value="phone">{t('studio:remap.rules.formatPhone', 'A phone number')}</option>
            </Select>
          </FormField>
          {NUMERIC.has(column.logicalType) ? (
            <>
              <FormField label={t('studio:remap.rules.min', 'Smallest')}>
                <Input
                  type="number"
                  value={validation.min ?? ''}
                  onChange={(event) => stageValidation({ min: event.target.value })}
                />
              </FormField>
              <FormField label={t('studio:remap.rules.max', 'Largest')}>
                <Input
                  type="number"
                  value={validation.max ?? ''}
                  onChange={(event) => stageValidation({ max: event.target.value })}
                />
              </FormField>
            </>
          ) : (
            <>
              <FormField label={t('studio:remap.rules.minLength', 'Shortest')}>
                <Input
                  type="number"
                  value={validation.minLength ?? ''}
                  onChange={(event) => stageValidation({ minLength: event.target.value })}
                />
              </FormField>
              <FormField label={t('studio:remap.rules.maxLength', 'Longest')}>
                <Input
                  type="number"
                  value={validation.maxLength ?? ''}
                  onChange={(event) => stageValidation({ maxLength: event.target.value })}
                />
              </FormField>
            </>
          )}
        </div>

        {venueLocal ? (
          <div className="flex items-center justify-between gap-2 text-[12.5px] text-fg" data-testid="rules-venue-local">
            <span>{t('studio:remap.rules.venueLocal', 'A time written here without a zone is the venue’s own time.')}</span>
            <Button size="sm" variant="ghost" onClick={() => buffer.drop(venueLocalKey)}>
              {t('studio:remap.rules.decided.remove', 'Remove this rule')}
            </Button>
          </div>
        ) : null}

        {pricedBy === undefined ? null : (
          <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface-2 p-3 text-[12.5px] text-fg" data-testid="rules-priced">
            <span className="text-body-sm font-semibold text-fg">{t('studio:remap.rules.decided.title', 'Decided by Adminium')}</span>
            <span>
              {t('studio:remap.rules.decided.priced', 'Written by the price rule of {table}: worked out inside every save, and set by nobody else.', {
                table: tableDisplayLabel(pricedBy),
              })}
            </span>
          </div>
        )}

        {copy !== undefined ||
        sequence !== undefined ||
        code !== undefined ||
        rollup !== undefined ||
        stamp !== undefined ||
        formula !== undefined ||
        format !== undefined ||
        scale !== undefined ||
        normalize !== undefined ||
        bounds !== undefined ||
        states !== undefined ? (
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3" data-testid="rules-decided">
            <div className="flex flex-col">
              <span className="text-body-sm font-semibold text-fg">
                {t('studio:remap.rules.decided.title', 'Decided by Adminium')}
              </span>
              <span className="text-[11.5px] text-fg-muted">
                {t(
                  'studio:remap.rules.decided.help',
                  'Adminium fills this in on every write, and a public endpoint can never let a visitor set it.',
                )}
              </span>
            </div>
            {[
              copy === undefined
                ? null
                : {
                    key: copyKey,
                    text: `${t('studio:remap.rules.decided.copy', 'Copied from {from} of the row {via} points at', {
                      from: copy.from,
                      via: copy.via,
                    })} — ${
                      copy.mode === 'always'
                        ? t('studio:remap.rules.decided.copyAlways', 'always, whatever the writer gives')
                        : t('studio:remap.rules.decided.copyDefault', 'unless the writer gives a value')
                    }`,
                  },
              sequence === undefined
                ? null
                : {
                    key: sequenceKey,
                    text: [
                      (sequence as { gapless?: true }).gapless === true
                        ? t('studio:remap.rules.decided.sequenceGapless', 'The next number in order, with no gaps and none repeated')
                        : t('studio:remap.rules.decided.sequence', 'The next number in order, from {start}', {
                            start: sequence.start ?? 1,
                          }),
                      (sequence as { scope?: string }).scope === undefined
                        ? null
                        : t('studio:remap.rules.decided.sequenceScope', 'counted separately for each {scope}', {
                            scope: (sequence as { scope?: string }).scope,
                          }),
                    ]
                      .filter((part) => part !== null)
                      .join('; '),
                  },
              rollup === undefined
                ? null
                : {
                    key: rollupKey,
                    text: [
                      rollup.latest !== undefined
                        ? t('studio:remap.rules.decided.rollupLatest', 'The {of} of its newest row in {from}, by {by}', {
                            of: rollup.latest.of,
                            by: rollup.latest.by,
                            from: tableName(rollup.from),
                          })
                        : rollup.percentBy !== undefined
                        ? t('studio:remap.rules.decided.rollupPercent', 'The {percent} percent of {sum} over its rows in {from}, rounded once for each percentage', {
                            percent: rollup.percentBy,
                            sum: rollup.sum,
                            from: tableName(rollup.from),
                          })
                        : rollup.times === undefined
                        ? t('studio:remap.rules.decided.rollup', 'The total of {sum} over its rows in {from}', {
                            sum: rollup.sum,
                            from: tableName(rollup.from),
                          })
                        : t('studio:remap.rules.decided.rollupTimes', 'The total of {sum} × {times} over its rows in {from}', {
                            sum: rollup.sum,
                            times: rollup.times,
                            from: tableName(rollup.from),
                          }),
                      rollup.latest?.row === undefined
                        ? null
                        : t('studio:remap.rules.decided.rollupLatestRow', 'and keeps that row’s key in {row}', { row: rollup.latest.row }),
                      rollup.where === undefined
                        ? null
                        : t('studio:remap.rules.decided.rollupWhere', 'counting only rows where {column} is {value}', {
                            column: rollup.where.column,
                            value: String(rollup.where.eq),
                          }),
                      rollup.balance === undefined
                        ? null
                        : t('studio:remap.rules.decided.rollupBalance', 'and keeps {balance} = {of} − {minus} − this total', {
                            balance: rollup.balance.column,
                            of: rollup.balance.of,
                            minus: (rollup.balance.minus ?? []).join(' − ') || '0',
                          }),
                      rollup.cap !== true
                        ? null
                        : rollup.capUnless === undefined
                          ? t('studio:remap.rules.decided.rollupCap', 'A write that would take the balance below zero is refused.')
                          : t('studio:remap.rules.decided.rollupCapUnless', 'A write that would take the balance below zero is refused, unless {column} is on for the row.', {
                              column: rollup.capUnless.column,
                            }),
                    ]
                      .filter((part) => part !== null)
                      .join('; '),
                  },
              stamp === undefined ? null : { key: stampKey, text: stampWhen(stamp) },
              formula === undefined
                ? null
                : {
                    key: formulaKey,
                    text: t('studio:remap.rules.decided.formula', 'Worked out from {columns} on every write', {
                      columns: formulaReads(formula.formula).join(', '),
                    }),
                  },
              format === undefined
                ? null
                : {
                    key: formatKey,
                    text: t('studio:remap.rules.decided.format', 'Written as {example}, from the number in {from}', {
                      example: `${format.prefixSetting === undefined ? (format.prefix ?? '') : '…'}${'1'.padStart(format.pad ?? 1, '0')}`,
                      from: format.from,
                    }),
                  },
              scale === undefined
                ? null
                : {
                    key: scaleKey,
                    text:
                      scale.scale === 'currency'
                        ? t('studio:remap.rules.decided.scaleCurrency', 'Rounded to the decimal places of its currency')
                        : t('studio:remap.rules.decided.scale', 'Rounded to {places} decimal places', { places: scale.scale }),
                  },
              normalize === undefined
                ? null
                : {
                    key: normalizeKey,
                    text:
                      normalize.normalize === 'email'
                        ? t('studio:remap.rules.decided.normalizeEmail', 'Stored trimmed and in lower case')
                        : t('studio:remap.rules.decided.normalizeTrim', 'Stored without spaces at either end'),
                  },
              code === undefined
                ? null
                : {
                    key: codeKey,
                    text: t('studio:remap.rules.decided.code', 'A random code like {example}', {
                      example: `${code.prefix ?? ''}${'X'.repeat(code.length)}`,
                    }),
                  },
              bounds === undefined
                ? null
                : {
                    key: boundsKey,
                    text: [
                      bounds.notAfter === undefined
                        ? null
                        : bounds.notAfter === 'today'
                          ? t('studio:remap.rules.bounds.notAfter', 'Never later than today')
                          : bounds.notAfter.days !== undefined
                            ? t('studio:remap.rules.bounds.notAfterDays', 'At most {days} days after {column}', { days: bounds.notAfter.days, column: boundColumn(bounds.notAfter) })
                            : t('studio:remap.rules.bounds.notAfterColumn', 'Never after {column}', { column: boundColumn(bounds.notAfter) }),
                      bounds.notBefore === undefined
                        ? null
                        : bounds.notBefore === 'now'
                          ? t('studio:remap.rules.bounds.notBeforeNow', 'Never before now, on a new row')
                          : t('studio:remap.rules.bounds.notBefore', 'Never before {column}', { column: boundColumn(bounds.notBefore) }),
                    ]
                      .filter((part) => part !== null)
                      .join('; '),
                  },
              states === undefined
                ? null
                : {
                    key: statesKey,
                    text: [
                      t('studio:remap.rules.decided.states', 'Changes only by the moves its rules allow'),
                      (states.lock?.when ?? []).length === 0
                        ? null
                        : t('studio:remap.rules.decided.statesLock', 'the row is locked while it is {states}', {
                            states: (states.lock?.when ?? []).join(', '),
                          }),
                    ]
                      .filter((part) => part !== null)
                      .join('; '),
                  },
            ].map((rule) => {
              if (rule === null) return null;
              const [op] = rule.key.split('::');
              const owner = shapeRuleOf(op ?? '', op === 'table.states' ? null : column.name);
              return (
                <div key={rule.key} className="flex flex-col gap-1.5" data-testid={`rule-${op ?? ''}`}>
                  <div className="flex items-center justify-between gap-2 text-[12.5px] text-fg">
                    <span className="flex flex-col gap-0.5">
                      <span>{rule.text}</span>
                      {owner === undefined ? null : (
                        <span className="text-[11.5px] text-fg-muted" data-testid="rule-set-by">
                          {t('studio:remap.rules.shape.setBy', 'Set by {addOn}', { addOn: owner.addOnName })}
                        </span>
                      )}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => (owner === undefined ? buffer.drop(rule.key) : setConfirming(rule.key))}
                    >
                      {t('studio:remap.rules.decided.remove', 'Remove this rule')}
                    </Button>
                  </div>
                  {owner !== undefined && confirming === rule.key ? (
                    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface p-2.5" role="alertdialog" data-testid="rule-confirm">
                      <span className="text-[12.5px] font-semibold text-fg">
                        {t('studio:remap.rules.shape.confirmTitle', 'Switch off a rule set by {addOn}?', { addOn: owner.addOnName })}
                      </span>
                      <span className="text-[12.5px] text-fg">{guaranteeText(owner)}</span>
                      <span className="text-[11.5px] text-fg-muted">
                        {t(
                          'studio:remap.rules.shape.confirmHelp',
                          'Once you change it, the rule is yours: no update of the app or the add-on puts it back.',
                        )}
                      </span>
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                          {t('studio:remap.rules.shape.keep', 'Keep it')}
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            setConfirming(null);
                            buffer.drop(rule.key);
                          }}
                        >
                          {t('studio:remap.rules.shape.switchOff', 'Switch it off')}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      {isEnum ? (
        <section className="flex flex-col gap-3" data-testid="enum-editor">
          <h4 className="text-body-sm font-semibold text-fg">
            {t('studio:remap.column.enum', 'Enum semantics')}
          </h4>
          <SegmentedControl
            aria-label={t('studio:remap.column.enumKind', 'Enum kind')}
            options={[
              {
                value: 'status-workflow',
                label: t('studio:remap.column.enumWorkflow', 'Workflow'),
                dot: 'accent',
              },
              {
                value: 'category-enum',
                label: t('studio:remap.column.enumCategory', 'Category'),
              },
            ]}
            value={currentEnumSemantic === 'status-workflow' ? 'status-workflow' : 'category-enum'}
            onValueChange={(next) => {
              if (next === currentEnumSemantic) return;
              buffer.stage({ op: 'column.semanticType', ...target, value: { semanticType: next } });
            }}
          />
          <ul className="flex flex-col gap-2">
            {enumValues.map((value) => (
              <li key={value} className="grid grid-cols-[minmax(4rem,1fr)_minmax(6rem,1.4fr)_auto] items-center gap-2">
                <MonoText className="truncate text-[12px]">{value}</MonoText>
                <Input
                  aria-label={t('studio:remap.column.enumLabelFor', 'Label for {value}', { value: value })}
                  value={labelText(enumLabels[value], labelLocale)}
                  placeholder={titleCase(value)}
                  onChange={(event) => {
                    const labels = { ...enumLabels };
                    if (event.target.value === '') delete labels[value];
                    else labels[value] = event.target.value;
                    stageEnum(labels, enumTones);
                  }}
                />
                <Select
                  aria-label={t('studio:remap.column.enumToneFor', 'Tone for {value}', { value: value })}
                  value={enumTones[value] ?? ''}
                  onChange={(event) => {
                    const tones = { ...enumTones };
                    if (event.target.value === '') delete tones[value];
                    else tones[value] = event.target.value;
                    stageEnum(enumLabels, tones);
                  }}
                >
                  <option value="">{t('studio:remap.column.enumToneAuto', 'auto')}</option>
                  {ENUM_TONES.map((tone) => (
                    <option key={tone} value={tone}>
                      {tone}
                    </option>
                  ))}
                </Select>
              </li>
            ))}
          </ul>
          <p className="text-[11.5px] text-fg-muted">
            {t(
              'studio:remap.column.enumHelper',
              'Workflow enums drive status pills and board columns; tones map values onto the semantic tint scale.',
            )}
          </p>
        </section>
      ) : null}
    </div>
  );
}
