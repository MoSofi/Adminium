// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The binding editor's cohort and funnel forms: who comes back, and how far
 * rows get. Presentation only; what they write, and what is still missing,
 * is `./cohortFunnelDraft.ts`.
 *
 * Every identifier is picked from the connection's snapshot, as everywhere in
 * the editor: a cohort's return table is one with a column that links to the
 * source, its link one of those columns; a funnel's stages come from a choice
 * column's own choices.
 */
import { Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, Checkbox, FormField, IconButton, NumberStepper, Select } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import type { SchemaColumn, SchemaTable } from '../../studio/api.js';
import { ColumnPicker, Section } from './bindingControls.js';
import {
  COHORT_PERIODS_MAX,
  COHORT_PERIODS_MIN,
  FUNNEL_DATES_MAX,
  type CohortDraft,
  type FunnelDraft,
  type SpecialIssue,
} from './cohortFunnelDraft.js';

/** The column types a cohort or a funnel reads as a date (as the server does: a time of day alone is not one). */
const DATED: ReadonlySet<string> = new Set(['date', 'timestamp', 'timestamptz']);

export const datedColumns = (columns: readonly SchemaColumn[]): SchemaColumn[] => columns.filter((column) => DATED.has(column.logicalType));

/** A choice column's choices in its own order: its allowed values, else its enum's; null when it names none. */
export function choicesOf(column: SchemaColumn | undefined, enums: readonly { id: string; values: string[] }[]): string[] | null {
  if (column === undefined) return null;
  const inline = (column as { options?: { values?: { value: string }[] } | null }).options?.values?.map((item) => item.value);
  if (inline !== undefined && inline.length > 0) return inline;
  if (column.enumRef !== null && column.enumRef !== undefined) return enums.find((one) => one.id === column.enumRef)?.values ?? null;
  return null;
}

/** The tables with a column that points at `source`, and those columns. */
export function returnTablesOf(tables: readonly SchemaTable[], source: SchemaTable | undefined): { table: SchemaTable; links: SchemaColumn[] }[] {
  if (source === undefined) return [];
  return tables
    .map((table) => ({ table, links: table.columns.filter((column) => column.references?.tableId === source.id) }))
    .filter((one) => one.links.length > 0);
}

const blank = (): string => t('builder.binding.columnPlaceholder', 'Choose a column…');

interface CohortFormProps {
  tables: readonly SchemaTable[];
  source: SchemaTable | undefined;
  draft: CohortDraft;
  onChange: (next: Partial<CohortDraft>) => void;
  issue: (issue: SpecialIssue) => boolean;
}

export function CohortForm({ tables, source, draft, onChange, issue }: CohortFormProps): ReactNode {
  const returnTables = returnTablesOf(tables, source);
  const returns = returnTables.find((one) => one.table.id === draft.returnsTable);
  return (
    <Section title={t('builder.binding.sectionCohort', 'Who comes back')}>
      <ColumnPicker
        label={t('builder.binding.cohort.first', 'First date')}
        helper={t('builder.binding.cohort.firstHelper', 'Each row joins the group of the week or month of this date.')}
        columns={datedColumns(source?.columns ?? [])}
        value={draft.first}
        onChange={(first) => onChange({ first })}
        blankLabel={blank()}
        {...(issue('first') ? { error: t('builder.binding.cohort.firstRequired', 'Pick the date each row starts on.') } : {})}
      />
      <FormField
        label={t('builder.binding.cohort.returns', 'Comes back in')}
        helper={
          source !== undefined && returnTables.length === 0
            ? t('builder.binding.cohort.noReturns', 'No table links to this one.')
            : t('builder.binding.cohort.returnsHelper', 'A table with a column that links to these rows.')
        }
        {...(issue('returnsTable') ? { error: t('builder.binding.cohort.returnsRequired', 'Pick the table rows come back in.') } : {})}
      >
        <Select
          mono
          disabled={returnTables.length === 0}
          value={draft.returnsTable}
          onChange={(event) => {
            const picked = returnTables.find((one) => one.table.id === event.target.value);
            // Its only link is the link; its dates are its own, so a date of another table is dropped.
            onChange({ returnsTable: event.target.value, link: picked?.links.length === 1 ? picked.links[0]!.name : '', returnsDate: '' });
          }}
        >
          <option value="">{t('builder.binding.cohort.returnsPlaceholder', 'Choose a table…')}</option>
          {returnTables.map((one) => (
            <option key={one.table.id} value={one.table.id}>
              {one.table.id}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-48 flex-1">
          <ColumnPicker
            label={t('builder.binding.cohort.link', 'Linked by')}
            columns={returns?.links ?? []}
            value={draft.link}
            onChange={(link) => onChange({ link })}
            blankLabel={blank()}
            {...(issue('link') ? { error: t('builder.binding.cohort.linkRequired', 'Pick the column that links to this table.') } : {})}
          />
        </div>
        <div className="min-w-48 flex-1">
          <ColumnPicker
            label={t('builder.binding.cohort.returnsDate', 'Date it came back')}
            columns={datedColumns(returns?.table.columns ?? [])}
            value={draft.returnsDate}
            onChange={(returnsDate) => onChange({ returnsDate })}
            blankLabel={blank()}
            {...(issue('returnsDate') ? { error: t('builder.binding.cohort.returnsDateRequired', 'Pick the date a row came back on.') } : {})}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <FormField label={t('builder.binding.cohort.unit', 'Group by')} className="min-w-36 flex-1">
          <Select value={draft.unit} onChange={(event) => onChange({ unit: event.target.value === 'week' ? 'week' : 'month' })}>
            <option value="week">{t('builder.binding.unit.week', 'Weekly')}</option>
            <option value="month">{t('builder.binding.unit.month', 'Monthly')}</option>
          </Select>
        </FormField>
        <FormField label={t('builder.binding.cohort.periods', 'Periods shown')} helper={t('builder.binding.cohort.periodsHelper', '2 to 12, this one included.')} className="w-40">
          <NumberStepper
            value={draft.periods}
            min={COHORT_PERIODS_MIN}
            max={COHORT_PERIODS_MAX}
            step={1}
            incrementLabel={t('builder.inspector.increment', 'Increase')}
            decrementLabel={t('builder.inspector.decrement', 'Decrease')}
            onValueChange={(next) => onChange({ periods: next ?? COHORT_PERIODS_MAX })}
          />
        </FormField>
        <FormField label={t('builder.binding.cohort.value', 'Each cell shows')} className="min-w-48 flex-1">
          <Select value={draft.value} onChange={(event) => onChange({ value: event.target.value === 'count' ? 'count' : 'percent' })}>
            <option value="percent">{t('builder.binding.cohort.percent', 'The share of the group')}</option>
            <option value="count">{t('builder.binding.cohort.count', 'How many came back')}</option>
          </Select>
        </FormField>
      </div>
    </Section>
  );
}

interface FunnelFormProps {
  source: SchemaTable | undefined;
  enums: readonly { id: string; values: string[] }[];
  draft: FunnelDraft;
  onChange: (next: Partial<FunnelDraft>) => void;
  issue: (issue: SpecialIssue) => boolean;
}

export function FunnelForm({ source, enums, draft, onChange, issue }: FunnelFormProps): ReactNode {
  const columns = source?.columns ?? [];
  const choiceColumns = columns.filter((column) => choicesOf(column, enums) !== null);
  const choices = choicesOf(columns.find((column) => column.name === draft.stageColumn), enums) ?? [];
  const dated = datedColumns(columns);
  const setDate = (index: number, name: string): void => onChange({ dates: draft.dates.map((date, slot) => (slot === index ? name : date)) });
  return (
    <Section title={t('builder.binding.sectionFunnel', 'How far rows get')}>
      <FormField label={t('builder.binding.funnel.by', 'Steps')}>
        <Select value={draft.by} onChange={(event) => onChange({ by: event.target.value === 'dates' ? 'dates' : 'stages' })}>
          <option value="stages">{t('builder.binding.funnel.byStages', 'A choice column’s stages')}</option>
          <option value="dates">{t('builder.binding.funnel.byDates', 'Date columns, in order')}</option>
        </Select>
      </FormField>

      {draft.by === 'stages' ? (
        <>
          <ColumnPicker
            label={t('builder.binding.funnel.stageColumn', 'Choice column')}
            columns={choiceColumns}
            value={draft.stageColumn}
            // Every choice is a step until some are taken out.
            onChange={(stageColumn) => onChange({ stageColumn, steps: choicesOf(columns.find((column) => column.name === stageColumn), enums) ?? [] })}
            blankLabel={blank()}
            {...(source !== undefined && choiceColumns.length === 0 ? { helper: t('builder.binding.funnel.noChoices', 'This table has no choice column.') } : {})}
            {...(issue('stageColumn') ? { error: t('builder.binding.funnel.stageColumnRequired', 'Pick a choice column.') } : {})}
          />
          {choices.length === 0 ? null : (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-body-sm text-fg-muted">{t('builder.binding.funnel.steps', 'Steps, in order')}</legend>
              <p className="text-caption text-fg-subtle">{t('builder.binding.funnel.stepsHelper', 'A row at a later step counts at every step before it.')}</p>
              <ol className="flex flex-col gap-2 rounded-xl border border-border p-3">
                {choices.map((choice) => (
                  <li key={choice}>
                    <label className="flex items-center gap-2 text-body-sm">
                      <Checkbox
                        checked={draft.steps.includes(choice)}
                        onCheckedChange={(next) =>
                          onChange({ steps: next === true ? [...draft.steps.filter((step) => step !== choice), choice] : draft.steps.filter((step) => step !== choice) })
                        }
                      />
                      <span className="font-mono">{choice}</span>
                    </label>
                  </li>
                ))}
              </ol>
              {issue('steps') ? (
                <p role="alert" className="text-caption text-danger">
                  {t('builder.binding.funnel.stepsRequired', 'Pick 2 to 12 steps.')}
                </p>
              ) : null}
            </fieldset>
          )}
        </>
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-body-sm text-fg-muted">{t('builder.binding.funnel.dates', 'A row reached a step when its date and every one before it are filled.')}</legend>
          <ol className="flex flex-col gap-2">
            {draft.dates.map((date, index) => (
              <li key={index} className="flex items-end gap-2">
                <div className="min-w-48 flex-1">
                  <ColumnPicker
                    label={t('builder.binding.funnel.step', 'Step {n}', { n: index + 1 })}
                    columns={dated}
                    value={date}
                    onChange={(name) => setDate(index, name)}
                    blankLabel={blank()}
                  />
                </div>
                {draft.dates.length > 2 ? (
                  <IconButton
                    size="md"
                    variant="ghost"
                    className="text-danger hover:text-danger"
                    label={t('builder.binding.funnel.removeStep', 'Remove step {n}', { n: index + 1 })}
                    onClick={() => onChange({ dates: draft.dates.filter((_unused, slot) => slot !== index) })}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </IconButton>
                ) : null}
              </li>
            ))}
          </ol>
          <div>
            <Button
              variant="secondary"
              size="sm"
              iconLeft={<Plus className="size-4" aria-hidden="true" />}
              disabled={draft.dates.length >= FUNNEL_DATES_MAX || dated.length <= draft.dates.length}
              onClick={() => onChange({ dates: [...draft.dates, ''] })}
            >
              {t('builder.binding.funnel.addStep', 'Add a step')}
            </Button>
          </div>
          {issue('dates') ? (
            <p role="alert" className="text-caption text-danger">
              {t('builder.binding.funnel.datesRequired', 'Pick 2 to 6 different date columns, with no step left empty.')}
            </p>
          ) : null}
        </fieldset>
      )}

      <label className="flex items-center gap-2 text-body-sm">
        <Checkbox checked={draft.follows} onCheckedChange={(next) => onChange({ follows: next === true })} />
        {t('builder.binding.funnel.follows', 'Only rows in the board’s period')}
      </label>
      {draft.follows ? (
        <ColumnPicker
          label={t('builder.binding.funnel.on', 'Period read on')}
          columns={dated}
          value={draft.on}
          onChange={(on) => onChange({ on })}
          blankLabel={draft.by === 'dates' ? t('builder.binding.funnel.onFirst', 'The first step’s date') : blank()}
          {...(issue('on') ? { error: t('builder.binding.funnel.onRequired', 'Pick the date the period is read on.') } : {})}
        />
      ) : null}
    </Section>
  );
}
