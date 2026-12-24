// SPDX-License-Identifier: MIT
/**
 * WHAT A STATUS PAGE SAYS OF ONE ROW: its steps, the values it lists and its
 * lines, in one language. A pure function of the page, the rows and the
 * language, so the same row always draws the same answer.
 *
 * Only what the page lists goes out, and of that only what may be read by
 * anybody NOW: a column the owner has since made secret, or marked as
 * personal data where the page does not say so, is left off, as are a code, a
 * staff member, a file and a place, whatever the manifest says. A state with
 * no step draws no steps, and never the state's own name.
 */
import { STATUS_LINES_MAX, type StatusPage, type StatusShown, type StatusSteps } from '@adminium/manifest';

import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { clockOf, readDay, readInstant } from '../crud/moments.js';
import { yesNoAsBoolean } from '../crud/yes-no.js';
import { labelIn, NO_EDITS } from '../i18n/label-for.js';

/** A value as the page writes it out: the reader's browser formats a number, a day and a moment. */
export type StatusValue =
  | { kind: 'text'; value: string }
  | { kind: 'number'; value: string }
  | { kind: 'money'; value: string; currency: string }
  | { kind: 'yesNo'; value: boolean }
  | { kind: 'day' | 'moment' | 'time'; value: string; to?: string };

export interface StatusStep {
  label: string;
  state: 'done' | 'now' | 'next' | 'stopped';
  at: StatusValue | null;
}

/** A choice's own word in the reader's language, or undefined when the app gave it none. */
export type ChoiceWord = (tableId: string, column: string, value: string) => string | undefined;

export interface DrawnStatus {
  title: string;
  steps: StatusStep[];
  show: { label: string; value: StatusValue }[];
  /** `steps`: how far each line is, in the order of `rows`; left out where the page's lines have none. */
  lines: { labels: string[]; rows: (StatusValue | null)[][]; steps?: StatusStep[][]; more: boolean } | null;
}

/** The longest text a page shows of one column. */
const TEXT_MAX = 2_000;
const NUMBERS: ReadonlySet<string> = new Set(['integer', 'bigint', 'decimal', 'float']);
const MOMENTS: ReadonlySet<string> = new Set(['timestamp', 'timestamptz', 'datetime']);

/** (The page comes with the owner's own words in it: `words.ts`.) */
export const say = (labels: Readonly<Record<string, string>>, language: string): string => labelIn(NO_EDITS, labels, language) ?? '';

/** Whether anybody with the link may read a column as it stands now. */
export function openColumn(table: ResolvedTable, name: string, personal: boolean): boolean {
  const column = table.columns.get(name);
  const effective = table.table.columns.find((one) => one.name === name);
  if (column === undefined || effective === undefined || column.isPrimaryKey || column.secret || (column.masked && !personal)) return false;
  return effective.code === undefined && effective.staff !== true && column.file === undefined && column.geo === undefined;
}

export interface Facts {
  /** The money the business counts in; null when it is not set. */
  currency: string | null;
  choice: ChoiceWord;
}

/** One column of a row, or null when it is empty or not to be shown. */
export function valueOf(table: ResolvedTable, row: Row, name: string, personal: boolean, facts: Facts): StatusValue | null {
  if (!openColumn(table, name, personal)) return null;
  const held = row[name];
  if (held === null || held === undefined || held === '') return null;
  const effective = table.table.columns.find((one) => one.name === name)!;
  const type = table.columns.get(name)!.logicalType;
  if (type === 'boolean') {
    const yes = yesNoAsBoolean(held);
    return typeof yes === 'boolean' ? { kind: 'yesNo', value: yes } : null;
  }
  if (type === 'date') {
    const day = readDay(held);
    return day === null ? null : { kind: 'day', value: day };
  }
  if (MOMENTS.has(type)) {
    const moment = readInstant(held);
    return moment === null ? null : { kind: 'moment', value: moment.toISOString() };
  }
  if (type === 'time') {
    const clock = clockOf(held);
    return clock === null ? null : { kind: 'time', value: clock };
  }
  if (NUMBERS.has(type)) {
    if (effective.semantics?.primary === 'money') {
      const own = row['currency'];
      const code = typeof own === 'string' && /^[A-Z]{3}$/.test(own) ? own : facts.currency;
      if (code !== null) return { kind: 'money', value: String(held), currency: code };
    }
    return { kind: 'number', value: String(held) };
  }
  // JSON, bytes and whatever else a column was changed into since are no words to show.
  if (typeof held !== 'string' || type === 'json') return null;
  return { kind: 'text', value: (facts.choice(table.id, name, held) ?? held).slice(0, TEXT_MAX) };
}

function shownOf(table: ResolvedTable, row: Row, entry: StatusShown, facts: Facts): StatusValue | null {
  const from = valueOf(table, row, entry.column, entry.personal === true, facts);
  if (from === null || entry.to === undefined || (from.kind !== 'day' && from.kind !== 'moment' && from.kind !== 'time')) return from;
  const to = valueOf(table, row, entry.to, entry.personal === true, facts);
  return to !== null && to.kind === from.kind ? { ...from, to: to.value } : from;
}

function stepsOf(steps: StatusSteps | undefined, table: ResolvedTable, row: Row, language: string, facts: Facts): StatusStep[] {
  if (steps === undefined) return [];
  const { column, path, stopped = [] } = steps;
  const state = openColumn(table, column, false) ? String(row[column] ?? '') : '';
  const at = (step: { at?: string | undefined }) => (step.at === undefined ? null : valueOf(table, row, step.at, false, facts));
  const end = stopped.find((step) => step.in.includes(state));
  if (end !== undefined) {
    // What was reached before it stopped is known only by the moments that were written.
    const reached = path.flatMap((step) => {
      const when = at(step);
      return when === null ? [] : [{ label: say(step.label, language), state: 'done' as const, at: when }];
    });
    return [...reached, { label: say(end.label, language), state: 'stopped', at: at(end) }];
  }
  const now = path.findIndex((step) => step.in.includes(state));
  if (now === -1) return [];
  return path.flatMap((step, i) => {
    const when = i <= now ? at(step) : null;
    // A step that says when it was reached and has no time was passed over, not reached: it is no part of this row's way.
    if (i < now && when === null && step.at !== undefined && openColumn(table, step.at, false)) return [];
    return [{ label: say(step.label, language), state: i < now ? ('done' as const) : i === now ? ('now' as const) : ('next' as const), at: when }];
  });
}

export function drawStatus(input: { page: StatusPage; table: ResolvedTable; row: Row; lines: { table: ResolvedTable; rows: readonly Row[] } | null; language: string; currency: string | null; choice: ChoiceWord }): DrawnStatus {
  const { page, table, row, lines, language } = input;
  const facts: Facts = { currency: input.currency, choice: input.choice };
  const show = (page.show ?? []).flatMap((entry) => {
    const value = shownOf(table, row, entry, facts);
    return value === null ? [] : [{ label: say(entry.label, language), value }];
  });
  const columns = lines === null ? [] : (page.lines?.show ?? []).filter((entry) => openColumn(lines.table, entry.column, entry.personal === true));
  return {
    title: say(page.title, language),
    steps: stepsOf(page.steps, table, row, language, facts),
    show,
    lines:
      lines === null || columns.length === 0 || lines.rows.length === 0
        ? null
        : {
            labels: columns.map((entry) => say(entry.label, language)),
            rows: lines.rows.slice(0, STATUS_LINES_MAX).map((line) => columns.map((entry) => shownOf(lines.table, line, entry, facts))),
            ...(page.lines?.steps === undefined ? {} : { steps: lines.rows.slice(0, STATUS_LINES_MAX).map((line) => stepsOf(page.lines!.steps, lines.table, line, language, facts)) }),
            more: lines.rows.length > STATUS_LINES_MAX,
          },
  };
}

