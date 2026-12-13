// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A CHAT'S PUBLIC HOLIDAYS: the days of a Holiday calendars set that close
 * the chat, as its settings name the set (`holidays`: `GB`, or
 * `GB/england-and-wales`).
 *
 * The days are the Holiday calendars add-on's own rows (its `holidays` table:
 * a country, an area for a regional set, a day and its name), read on the
 * chat's own database. A chat with no set named, or a database without the
 * add-on, has no closed days: it opens on a holiday as on any day. Only the
 * days near now are read: the window only ever asks whether it is open now,
 * and when it opens next.
 *
 * Read only. Nothing here writes the add-on's rows or the chat's.
 */
import { sql, type Kysely } from 'kysely';

import type { AddOnInstalls } from '../apps/table-ref.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { readDay } from '../crud/moments.js';

/** The add-on that keeps the public holidays, and its table of days. */
export const HOLIDAY_CALENDARS_ADD_ON = 'holiday-calendars';
const HOLIDAYS_REF = 'holidays';
/** How far ahead the days are read, past today: a fortnight of holidays at most is ever in the way. */
const DAYS_AHEAD = 60;
/** The most days one set holds in that window, read. */
const DAYS_MAX = 400;
/** The most sets listed for the settings card. */
const SETS_MAX = 200;

/** A set as the settings name it, read into its country and its area (null: the whole country). */
export function holidaySetOf(name: string): { country: string; region: string | null } {
  const [country, region] = name.split('/');
  return { country: country ?? '', region: region === undefined || region === '' ? null : region };
}

/** The set's name, as the settings hold it. */
export const holidaySetName = (country: string, region: string | null): string => (region === null ? country : `${country}/${region}`);

/** The Holiday calendars table of days on this database, or null when the add-on (or its table) is not there. */
export function holidaysTable(installs: AddOnInstalls, view: SnapshotView, connectionId: string): ResolvedTable | null {
  const installed = installs.installed(connectionId, HOLIDAY_CALENDARS_ADD_ON);
  if (installed === null || (installed.status !== 'installed' && installed.status !== 'disabled')) return null;
  const id = installs.tableOf(connectionId, HOLIDAY_CALENDARS_ADD_ON, HOLIDAYS_REF);
  if (id === null) return null;
  try {
    const table = view.table(id);
    return ['country', 'region', 'day'].every((column) => table.columns.has(column)) ? table : null;
  } catch {
    return null;
  }
}

const dayText = (at: number): string => new Date(at).toISOString().slice(0, 10);

/**
 * The days of the named set from yesterday to {@link DAYS_AHEAD} days on
 * (by the server's UTC day, a day either side of any zone), `yyyy-mm-dd`.
 * None when the set is not named or the add-on is not there.
 */
export async function closedDaysOf(db: Kysely<SourceDatabase>, table: ResolvedTable | null, set: string | null, at: number): Promise<Set<string>> {
  const out = new Set<string>();
  if (table === null || set === null) return out;
  const { country, region } = holidaySetOf(set);
  let query = db
    .selectFrom(table.id as never)
    .select(sql.ref('day').as('day') as never)
    .where(sql.ref('country'), '=', country)
    .where(sql.ref('day'), '>=', dayText(at - 86_400_000) as never)
    .where(sql.ref('day'), '<=', dayText(at + DAYS_AHEAD * 86_400_000) as never);
  query = region === null ? query.where(sql.ref('region'), 'is', null) : query.where(sql.ref('region'), '=', region);
  const rows = (await query.limit(DAYS_MAX).execute()) as { day: unknown }[];
  for (const row of rows) {
    const day = readDay(row.day);
    if (day !== null) out.add(day);
  }
  return out;
}

/** One set Holiday calendars holds, as the settings card offers it. */
export interface HolidaySet {
  /** What the settings hold: `GB`, `GB/england-and-wales`. */
  set: string;
  country: string;
  region: string | null;
  /** The next holiday of the set from today, or null when none is held. */
  next: { day: string; name: string } | null;
}

/** The sets Holiday calendars holds on this database, each with its next day; empty when the add-on is not there. */
export async function holidaySetsOf(db: Kysely<SourceDatabase>, table: ResolvedTable | null, at: number): Promise<HolidaySet[]> {
  if (table === null) return [];
  const today = dayText(at);
  const named = table.columns.has('name');
  const rows = (await db
    .selectFrom(table.id as never)
    .select([sql.ref('country').as('country'), sql.ref('region').as('region'), sql.ref('day').as('day'), ...(named ? [sql.ref('name').as('name')] : [])] as never)
    .where(sql.ref('day'), '>=', today as never)
    .orderBy(sql.ref('day') as never)
    .limit(5000)
    .execute()) as { country: unknown; region: unknown; day: unknown; name?: unknown }[];
  const sets = new Map<string, HolidaySet>();
  for (const row of rows) {
    if (typeof row.country !== 'string') continue;
    const region = typeof row.region === 'string' && row.region !== '' ? row.region : null;
    const set = holidaySetName(row.country, region);
    if (sets.has(set)) continue;
    const day = readDay(row.day);
    sets.set(set, { set, country: row.country, region, next: day === null ? null : { day, name: typeof row.name === 'string' ? row.name : '' } });
    if (sets.size >= SETS_MAX) break;
  }
  return [...sets.values()].sort((a, b) => a.set.localeCompare(b.set));
}
