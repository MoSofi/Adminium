// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ACCOUNTANT'S LEAVE REPORT: one line per person and day away, with the
 * place, the type of leave, the part of the day and how much it counts.
 *
 * Nothing here works a figure out. What a day counts is what `leaveState`
 * charged it, overdraft included, and whether it counts yet is `dayStanding`:
 * a request still waiting is not leave. A day displaced by a sick report stays
 * charged until HR hands it back, but the person was not away on it, so only a
 * day holding its slot gets a line, and the sickness has its own.
 *
 * The type stays, sickness included (R5): whoever runs pay needs it. So the
 * file has one named door, one reader and 24 hours (`routes/leave/report.ts`).
 */
import { leaveCore as core } from '@adminium/manifest';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import { labelColumnFor } from '../crud/labels.js';
import type { Row } from '../crud/mask.js';
import type { WriteTarget } from '../crud/write-context.js';
import type { WriterColumn } from '../export/writer.js';
import { countFactsOf, readSetup, todayOf, virtualYear } from './facts.js';
import { replayDays, replayLots } from './replay-input.js';
import { keptRows } from './rows.js';
import type { LeaveDb, LeaveRuntime } from './types.js';

/** Where a download of the report is marked in the read log: its people were logged when the file was made. */
export const LEAVE_REPORT_REF = 'leave-report';

/** How long a report can be downloaded, whatever the server keeps other exports for. */
export const LEAVE_REPORT_MS = 24 * 60 * 60 * 1000;

/** The file's columns. Fixed: nobody picks what goes to an accountant. */
export const LEAVE_REPORT_COLUMNS: readonly WriterColumn[] = [
  { key: 'name', header: 'Name', numeric: false },
  { key: 'place', header: 'Place', numeric: false },
  { key: 'date', header: 'Date', numeric: false },
  { key: 'type', header: 'Type of leave', numeric: false },
  { key: 'part', header: 'Part of day', numeric: false },
  { key: 'amount', header: 'Amount', numeric: true },
  { key: 'unit', header: 'Unit', numeric: false },
];

export interface LeaveReportInput {
  from: string;
  to: string;
  locationIds?: readonly string[] | undefined;
}

export interface LeaveReportRow {
  personId: string;
  name: string;
  place: string;
  date: string;
  type: string;
  part: 'Full day' | 'Morning' | 'Afternoon';
  amount: string;
  unit: 'days' | 'hours';
}

/** A stored count as the file says it: thousandths of a day, or minutes as hours. */
export function amountText(units: number, basis: core.LeaveBasis): string {
  const [per, places] = basis === 'minutes' ? [60, 2] : [core.UNITS_PER_DAY, 3];
  return (units / per).toFixed(places).replace(/\.?0+$/, '');
}

/** A table's rows by id, as their label reads. An app with no label column leaves the caller its fallback. */
async function labelsOf(target: WriteTarget, tableId: string): Promise<Map<string, string>> {
  const table = target.view.table(tableId);
  const named = table.table.keyField ?? labelColumnFor(target.view, table);
  const column = named === null ? undefined : table.columns.get(named);
  if (column === undefined || column.secret) return new Map();
  const db = target.db as unknown as LeaveDb;
  const rows = (await db.selectFrom(table.id as never).select(['id', column.name] as never).execute()) as Row[];
  return new Map(rows.flatMap((row) => (row[column.name] === null || row[column.name] === undefined ? [] : [[String(row['id']), String(row[column.name])] as const])));
}

/** What the file holds: real staff's lines, and how many lines of sample people were left out. */
export interface LeaveReport {
  rows: LeaveReportRow[];
  sampleRowsSkipped: number;
}

/**
 * The report's lines for a period, sorted by person and day. Reads only.
 *
 * A sample person is left out whole: their name must never reach whoever runs
 * pay. Their lines are still worked out, as of `sampleAsOf` as every leave
 * read does, so the file can say how many it skipped.
 */
export async function leaveReportRows(target: WriteTarget, rule: TableLeaveRule, input: LeaveReportInput, runtime: Pick<LeaveRuntime, 'isSample'>, now: number): Promise<LeaveReport> {
  const db = target.db as unknown as LeaveDb;
  const setup = await readSetup(db, rule, now);
  const kept = keptRows(db, target.view, rule, target.dialect);
  const [names, places, typeNames] = [await labelsOf(target, rule.tables.people), await labelsOf(target, rule.tables.locations), await labelsOf(target, rule.tables.types)];
  const wanted = input.locationIds === undefined ? null : new Set(input.locationIds);
  const within = (day: string): boolean => day >= input.from && day <= input.to;
  const out: LeaveReportRow[] = [];
  let sampleRowsSkipped = 0;

  for (const person of setup.people.values()) {
    if (wanted !== null && (person.locationId === null || !wanted.has(person.locationId))) continue;
    const stored = await kept.days(person.id);
    if (!stored.some((row) => row.live && within(row.day))) continue;
    const sample = await runtime.isSample(target, rule, person.id);
    const sampleAsOf = sample && rule.sampleAsOf !== undefined ? rule.sampleAsOf : null;
    const today = todayOf(setup, person.id);
    const basis = countFactsOf(setup, person.id).basis ?? 'days';
    for (const type of setup.types.values()) {
      const ofType = stored.filter((row) => row.typeId === type.id);
      if (!ofType.some((row) => row.live && within(row.day))) continue;
      const lots = type.isBalance ? await kept.lots(person.id, type.id) : [];
      const entries = lots.length === 0 ? [] : await kept.entries(lots.map((lot) => lot.id));
      const state = core.leaveState({ lots: replayLots(lots, entries), days: replayDays(ofType), today, sampleAsOf, openYear: type.isBalance ? virtualYear(setup, person.id, type) : undefined });
      const charged = new Map<string, number>();
      for (const charge of state.result.charges) charged.set(charge.dayId, (charged.get(charge.dayId) ?? 0) + charge.units);

      const byDate = new Map<string, { parts: Set<string>; units: number }>();
      for (const row of ofType) {
        if (!row.live || !within(row.day) || core.dayStanding(row, state.asOf) === 'pending') continue;
        const units = charged.get(row.id) ?? 0;
        if (units <= 0) continue;
        const held = byDate.get(row.day) ?? { parts: new Set<string>(), units: 0 };
        held.parts.add(row.part);
        held.units += units;
        byDate.set(row.day, held);
      }
      for (const [date, held] of byDate) {
        if (sample) {
          sampleRowsSkipped += 1;
          continue;
        }
        out.push({
          personId: person.id,
          name: names.get(person.id) ?? `Person ${person.id}`,
          place: person.locationId === null ? '' : (places.get(person.locationId) ?? person.locationId),
          date,
          type: typeNames.get(type.id) ?? type.code,
          part: held.parts.size > 1 ? 'Full day' : held.parts.has('am') ? 'Morning' : 'Afternoon',
          amount: amountText(held.units, basis),
          unit: basis === 'minutes' ? 'hours' : 'days',
        });
      }
    }
  }
  const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return { rows: out.sort((a, b) => order(a.name, b.name) || order(a.personId, b.personId) || order(a.date, b.date) || order(a.type, b.type)), sampleRowsSkipped };
}
