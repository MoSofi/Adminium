// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The two bindings a plain query cannot say, as the binding editor authors
 * them: who comes back (`kind: 'cohort'`) and how far rows get
 * (`kind: 'funnel'`). The pure half: the flat form state, the descriptor it
 * writes, the descriptor read back into a form, and what is still missing.
 *
 * WHAT IT WRITES IS WHAT THE SERVER READS. `apps/server/src/widget-data/
 * cohorts.ts` (`cohortOf`) and `funnels.ts` (`funnelOf`) refuse anything else
 * with a 422 on the next page load; the rules here mirror theirs so a form
 * that saves is a card that draws:
 *
 * - a cohort is a `matrix` over a source table: a date column of its rows
 *   (`first`), a return table with a column that links to the source and a
 *   date of its own, week or month, 2 to 12 periods, a share or a count;
 * - a funnel is `categorical`: a choice column's stages (2 to 12, in order)
 *   or 2 to 6 date columns in order; optionally over the board's period,
 *   read on a date column (in dates mode the first step's when none is
 *   named);
 * - both are saved as `v: 2`, the version that reads them, and carry nothing
 *   a table query carries (no measure, no filters, no window).
 */

import type { CompilableDataShape, QueryDescriptor } from '@adminium/engine/config';

import { PERIOD_PARAM } from '../placePeriod.js';

/** What a binding reads: rows of a table, who comes back, or how far rows get. */
export type ReadKind = 'table-query' | 'cohort' | 'funnel';

export const COHORT_PERIODS_MIN = 2;
export const COHORT_PERIODS_MAX = 12;
export const FUNNEL_STAGES_MIN = 2;
export const FUNNEL_STAGES_MAX = 12;
export const FUNNEL_DATES_MIN = 2;
export const FUNNEL_DATES_MAX = 6;

export interface CohortDraft {
  /** The source rows' own date: the period each row's cohort is. */
  first: string;
  /** The return table's id (`public.orders`, or bare `orders`). */
  returnsTable: string;
  /** The return table's column that points at the source table. */
  link: string;
  /** The return table's date: the period a row came back in. */
  returnsDate: string;
  unit: 'week' | 'month';
  periods: number;
  value: 'percent' | 'count';
}

export interface FunnelDraft {
  by: 'stages' | 'dates';
  /** A choice column of the source. */
  stageColumn: string;
  /** Its choices that are steps, in the column's own order; all of them when every one is. */
  steps: string[];
  /** 2–6 date columns, in order; a blank slot is unfilled. */
  dates: string[];
  /** Over the board's period, or over every row. */
  follows: boolean;
  /** The date column the period is read on; blank in dates mode reads the first step's. */
  on: string;
}

/** Which control of a cohort or funnel form is still missing something. */
export type SpecialIssue = 'table' | 'first' | 'returnsTable' | 'link' | 'returnsDate' | 'stageColumn' | 'steps' | 'dates' | 'on';

export type SpecialBuildResult = { ok: true; descriptor: QueryDescriptor } | { ok: false; issues: SpecialIssue[] };

/** The source the form has picked, as `BindingDraft` holds it. */
export interface SpecialSource {
  connectionId: string;
  schema: string;
  table: string;
  sourceType: 'table' | 'view';
}

/**
 * The kinds the editor offers a widget, by the shapes it draws: rows of a table always, a cohort to a card that
 * draws a grid of rows by columns, a funnel to one that draws a value per category. None when it draws none.
 */
export function readKindsFor(shapes: readonly CompilableDataShape[]): ReadKind[] {
  if (shapes.length === 0) return [];
  return ['table-query', ...(shapes.includes('matrix') ? (['cohort'] as const) : []), ...(shapes.includes('categorical') ? (['funnel'] as const) : [])];
}

/** A descriptor's kind as the editor reads it: anything it does not author is a table query. */
export function readKindOf(descriptor: QueryDescriptor | undefined): ReadKind {
  return descriptor?.kind === 'cohort' || descriptor?.kind === 'funnel' ? descriptor.kind : 'table-query';
}

export function emptyCohort(): CohortDraft {
  return { first: '', returnsTable: '', link: '', returnsDate: '', unit: 'month', periods: COHORT_PERIODS_MAX, value: 'percent' };
}

export function emptyFunnel(): FunnelDraft {
  return { by: 'stages', stageColumn: '', steps: [], dates: ['', ''], follows: false, on: '' };
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** A stored cohort back into the form; what it does not say takes the server's own default. */
export function cohortFromDescriptor(descriptor: QueryDescriptor): CohortDraft {
  const raw = (descriptor.cohort ?? {}) as Record<string, unknown>;
  const returns = (typeof raw['returns'] === 'object' && raw['returns'] !== null ? raw['returns'] : {}) as Record<string, unknown>;
  const periods = typeof raw['periods'] === 'number' ? Math.min(COHORT_PERIODS_MAX, Math.max(COHORT_PERIODS_MIN, Math.round(raw['periods']))) : COHORT_PERIODS_MAX;
  return {
    first: text(raw['first']),
    returnsTable: text(returns['table']),
    link: text(returns['link']),
    returnsDate: text(returns['date']),
    unit: raw['unit'] === 'week' ? 'week' : 'month',
    periods,
    value: raw['value'] === 'count' ? 'count' : 'percent',
  };
}

/** A stored funnel back into the form. A fixed period has no control and is dropped (the editor says so first). */
export function funnelFromDescriptor(descriptor: QueryDescriptor): FunnelDraft {
  const raw = (descriptor.funnel ?? {}) as Record<string, unknown>;
  const stages = (typeof raw['stages'] === 'object' && raw['stages'] !== null ? raw['stages'] : null) as Record<string, unknown> | null;
  const dates = Array.isArray(raw['dates']) ? raw['dates'].map(text) : null;
  return {
    by: dates !== null ? 'dates' : 'stages',
    stageColumn: text(stages?.['column']),
    steps: Array.isArray(stages?.['steps']) ? (stages['steps'] as unknown[]).map(text).filter((step) => step !== '') : [],
    dates: dates ?? ['', ''],
    follows: typeof raw['param'] === 'string',
    on: text(raw['on']),
  };
}

/** Whether saving this cohort or funnel from the form would drop part of it: a fixed period, or another page control. */
export function specialIsLossy(descriptor: QueryDescriptor): boolean {
  if (descriptor.kind !== 'funnel') return false;
  const raw = (descriptor.funnel ?? {}) as Record<string, unknown>;
  return raw['period'] !== undefined || (raw['param'] !== undefined && raw['param'] !== PERIOD_PARAM);
}

function sourceOf(source: SpecialSource): QueryDescriptor['source'] {
  return { name: source.table, type: source.sourceType, ...(source.schema === '' ? {} : { schema: source.schema }) };
}

export function descriptorFromCohort(source: SpecialSource, draft: CohortDraft): SpecialBuildResult {
  const issues: SpecialIssue[] = [];
  if (source.table === '') issues.push('table');
  if (draft.first === '') issues.push('first');
  if (draft.returnsTable === '') issues.push('returnsTable');
  if (draft.link === '') issues.push('link');
  if (draft.returnsDate === '') issues.push('returnsDate');
  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    descriptor: {
      v: 2,
      kind: 'cohort',
      connectionId: source.connectionId,
      source: sourceOf(source),
      shape: 'matrix',
      cohort: {
        first: draft.first,
        returns: { table: draft.returnsTable, link: draft.link, date: draft.returnsDate },
        unit: draft.unit,
        periods: Math.min(COHORT_PERIODS_MAX, Math.max(COHORT_PERIODS_MIN, Math.round(draft.periods))),
        value: draft.value,
      },
    } as QueryDescriptor,
  };
}

/**
 * The funnel the form says. Steps are the chosen choices in the column's own order (`choices`); when every choice is
 * chosen the column's own order is kept by leaving `steps` out, so a choice added later joins the funnel.
 */
export function descriptorFromFunnel(source: SpecialSource, draft: FunnelDraft, choices: readonly string[]): SpecialBuildResult {
  const issues: SpecialIssue[] = [];
  if (source.table === '') issues.push('table');
  let named: Record<string, unknown> | null = null;
  if (draft.by === 'stages') {
    const steps = choices.filter((choice) => draft.steps.includes(choice));
    if (draft.stageColumn === '') issues.push('stageColumn');
    else if (steps.length < FUNNEL_STAGES_MIN || steps.length > FUNNEL_STAGES_MAX) issues.push('steps');
    named = { stages: { column: draft.stageColumn, ...(steps.length === choices.length ? {} : { steps }) } };
  } else {
    const dates = draft.dates.filter((date) => date !== '');
    if (dates.length < FUNNEL_DATES_MIN || dates.length > FUNNEL_DATES_MAX || new Set(dates).size !== dates.length || dates.length !== draft.dates.length) issues.push('dates');
    named = { dates };
  }
  // In stages mode a period needs the date it is read on; in dates mode the first step's is read when none is named.
  if (draft.follows && draft.by === 'stages' && draft.on === '') issues.push('on');
  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    descriptor: {
      v: 2,
      kind: 'funnel',
      connectionId: source.connectionId,
      source: sourceOf(source),
      shape: 'categorical',
      funnel: { ...named, ...(draft.follows ? { param: PERIOD_PARAM, ...(draft.on === '' ? {} : { on: draft.on }) } : {}) },
    } as QueryDescriptor,
  };
}
