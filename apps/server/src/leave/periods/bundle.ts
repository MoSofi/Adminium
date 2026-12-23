// SPDX-License-Identifier: MIT
/**
 * ONE PERSON'S CLOSED YEAR, DELETED WHOLE. The record class an app marks
 * `bundle` is this step's: the nightly sweep hands it the class's cutoff, and
 * each person's years whose time is up go, one transaction per person-year
 * under that person's lock, as plain deletes (no write path: nothing to cap,
 * settle or picture in the audit log). A short line in the audit log says what
 * went.
 *
 * A year is the person's lots that count in it (a carried lot counts in the
 * year it feeds), their entries, the days of requests that end in it (a
 * request across a year's end belongs to its later year) and of no request,
 * what was charged, the year's summary row, those requests with their events,
 * sick records and notes, and the person's lines of runs about that year.
 *
 * It goes only when nothing depends on it, so every figure still kept stays
 * exactly what it was:
 *  - every lot of it is sealed, and expired before the cutoff;
 *  - no request of it is still waiting, reported or asked to change;
 *  - what was charged stays inside it: no day of it took from another year's
 *    lot, and no other day took from one of its lots;
 *  - no run line about it can still be undone (a later run stands over each);
 *  - the person is under no hold, and is not one of the sample's; and no row
 *    that names a request of it is a held person's;
 *  - no record that is kept points at a request of it (`stays` counts those).
 *
 * WHAT ONLY NAMES A REQUEST lets go of it: the notices and mails written about
 * it keep their own time, lose the link as the request goes, and one that had
 * not gone yet is skipped (`retention/let-go.ts`). Without that the database
 * would keep every year in which somebody was told about a request.
 * A year that fails any of these is kept, and asked again the next night.
 */
import { LEAVE_STATES, leaveCore as core } from '@adminium/manifest';
import { auditRepo, type MetaDb } from '@adminium/meta';

import type { TableLeaveRule } from '../../connections/effective-schema.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { dayOf } from '../../crud/states.js';
import type { WriteTarget } from '../../crud/write-context.js';
import { readSetup, todayOf } from '../facts.js';
import { personLock } from '../locks.js';
import type { ReleasedLink } from '../../outbox/release.js';
import { holdsLock, holdsNow, type HoldsNow } from '../../retention/hold-now.js';
import { blockersOf, emptyLinks, inboundOf, type LettingGo } from '../../retention/let-go.js';
import type { BundleDone, BundleInput, DueYear } from '../../retention/record-classes.js';
import { keptRows, type KeptRows } from '../rows.js';
import type { LeaveDb } from '../types.js';

const BATCH = 200;

export interface LeaveBundleDeps {
  meta: MetaDb;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  data(connectionId: string): Promise<Pick<WriteTarget, 'db' | 'dialect'>>;
  /** The app a table is the app's own of. */
  appKeyOf(connectionId: string, tableId: string): Promise<string | null>;
  /** The links of an app's message table that let go of a table's rows as they go. */
  releases?: ((connectionId: string, tableId: string) => Promise<readonly ReleasedLink[]>) | undefined;
  isSample(target: WriteTarget, rule: TableLeaveRule, employeeId: string): Promise<boolean>;
  log?: { warn(fields: object, message: string): void } | undefined;
}

/** `cutoff`: a lot expired before this day is past its period. */
export type LeaveBundleInput = BundleInput;

/** The rows one person-year is, by kept table; null when the year must stay. */
interface Bundle {
  /** The day the last of its lots expired; null when it has none. */
  last: string | null;
  lots: string[];
  entries: string[];
  charges: string[];
  days: string[];
  balances: string[];
  requests: string[];
  lines: string[];
}

const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));

/** Rows of a table whose column is one of these values, a batch at a time. */
async function rowsIn(db: LeaveDb, tableId: string, column: string, values: readonly string[], select: readonly string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (let at = 0; at < values.length; at += BATCH) {
    out.push(...((await db.selectFrom(tableId as never).select(select as never).where(db.dynamic.ref(column), 'in', values.slice(at, at + BATCH) as never).execute()) as Row[]));
  }
  return out;
}

async function deleteIn(db: LeaveDb, tableId: string, column: string, values: readonly string[]): Promise<void> {
  for (let at = 0; at < values.length; at += BATCH) await db.deleteFrom(tableId as never).where(db.dynamic.ref(column), 'in', values.slice(at, at + BATCH) as never).execute();
}

/** What one person's year is, or null when something still depends on it or it is not yet due. */
async function bundleOf(db: LeaveDb, kept: KeptRows, requestTable: ResolvedTable, employeeId: string, year: number, cutoff: string, types: readonly string[]): Promise<Bundle | null> {
  const balances: string[] = [];
  const lots: string[] = [];
  let last: string | null = null;
  for (const typeId of types) {
    const balance = await kept.balance(employeeId, typeId, year);
    if (balance === null) continue;
    balances.push(String(balance['id']));
    for (const lot of await kept.lots(employeeId, typeId)) {
      if (lot.balanceId !== String(balance['id'])) continue;
      // Sealed, and past its period: a lot with no last day is never due.
      if (lot.state !== 'sealed' || lot.date === null || lot.date >= cutoff) return null;
      lots.push(lot.id);
      if (last === null || lot.date > last) last = lot.date;
    }
  }
  if (balances.length === 0) return null;
  const requests = (await kept.requestsIn(requestTable, employeeId, [...LEAVE_STATES])).filter((row) => {
    const last = dayOf(row['last_day']);
    return last !== null && core.yearOf(last) === year;
  });
  if (requests.some((row) => ['pending', 'reported'].includes(String(row['status'])) || dayOf(row['proposal_first_day']) !== null)) return null;
  const requestIds = new Set(requests.map((row) => String(row['id'])));
  const days = (await kept.days(employeeId)).filter((row) => (row.requestId === null ? core.yearOf(row.day) === year : requestIds.has(row.requestId)));
  // A day of a request that ends in a later year is that year's: one in this year that is not, keeps this year.
  if ((await kept.days(employeeId)).some((row) => row.requestId !== null && !requestIds.has(row.requestId) && core.yearOf(row.day) === year)) return null;
  const dayIds = new Set(days.map((row) => row.id));
  const lotIds = new Set(lots);
  const charges = kept.table('charges').id;
  const onDays = await kept.charges([...dayIds]);
  const onLots = await rowsIn(db, charges, 'lot_id', lots, ['id', 'day_id']);
  if (onDays.some((one) => !lotIds.has(one.lotId)) || onLots.some((one) => !dayIds.has(String(one['day_id'])))) return null;
  const entries = await rowsIn(db, kept.table('entries').id, 'lot_id', lots, ['id']);
  // The person's lines of runs about this year: each must have a later run standing over it, so none can be undone.
  const lines: string[] = [];
  for (const row of await rowsIn(db, kept.table('runLines').id, 'employee_id', [employeeId], ['id', 'run_id', 'leave_type_id', 'outcome'])) {
    const run = await kept.byId('runs', String(row['run_id']));
    if (run === null || Number(run['year']) !== year) continue;
    if (row['outcome'] === 'done' && (await kept.laterLine(employeeId, text(row['leave_type_id']), String(row['run_id']))) === null) return null;
    lines.push(String(row['id']));
  }
  // A line an entry kept in another year still names stays with it.
  const named = new Set((await rowsIn(db, kept.table('entries').id, 'run_line_id', lines, ['run_line_id', 'lot_id'])).filter((one) => !lotIds.has(String(one['lot_id']))).map((one) => String(one['run_line_id'])));
  return {
    last,
    lots,
    entries: entries.map((one) => String(one['id'])),
    charges: [...new Set([...onDays.map((one) => one.id), ...onLots.map((one) => String(one['id']))])],
    days: [...dayIds],
    balances,
    requests: [...requestIds],
    lines: lines.filter((id) => !named.has(id)),
  };
}

/** Deletes it, children first. Answers how many rows went. */
async function deleteBundle(db: LeaveDb, kept: KeptRows, rule: TableLeaveRule, requests: LettingGo, bundle: Bundle): Promise<number> {
  await kept.remove('charges', bundle.charges);
  await kept.remove('entries', bundle.entries);
  await kept.remove('leaveDays', bundle.days);
  await kept.remove('lots', bundle.lots);
  await kept.remove('balances', bundle.balances);
  const events = kept.table('events').id;
  const eventRows = await rowsIn(db, events, 'request_id', bundle.requests, ['id']);
  await deleteIn(db, events, 'request_id', bundle.requests);
  await deleteIn(db, rule.tables.sick, 'request_id', bundle.requests);
  await deleteIn(db, rule.tables.notes, 'request_id', bundle.requests);
  if (bundle.requests.length > 0) await emptyLinks(requests, db, bundle.requests);
  await deleteIn(db, requests.table.id, 'id', bundle.requests);
  await kept.remove('runLines', bundle.lines);
  return bundle.charges.length + bundle.entries.length + bundle.days.length + bundle.lots.length + bundle.balances.length + eventRows.length + bundle.requests.length + bundle.lines.length;
}

/** How many rows a year is, its requests' events among them. */
async function sizeOf(db: LeaveDb, kept: KeptRows, bundle: Bundle): Promise<number> {
  const events = await rowsIn(db, kept.table('events').id, 'request_id', bundle.requests, ['id']);
  return bundle.charges.length + bundle.entries.length + bundle.days.length + bundle.lots.length + bundle.balances.length + events.length + bundle.requests.length + bundle.lines.length;
}

/** What keeps a year that is due: a hold, which needs no word, or records that point at its requests, by table. Null when nothing does. */
async function keptBy(db: LeaveDb, holds: HoldsNow, people: ResolvedTable, personId: string, requests: LettingGo, bundle: Bundle): Promise<{ requests: Set<string>; by: Set<string> } | null> {
  const out = { requests: new Set<string>(), by: new Set<string>() };
  const source = db as never;
  if ((await holds.heldAmong(source, people, [{ [people.primaryKey[0] ?? 'id']: personId }], false)).size > 0) return out;
  let held = false;
  for (let at = 0; at < bundle.requests.length; at += BATCH) {
    const keys = bundle.requests.slice(at, at + BATCH);
    // Whoever is on hold and is named by a request, as the one who decided on it, keeps it too.
    if (holds.any && (await holds.heldAmong(source, requests.table, await rowsIn(db, requests.table.id, 'id', keys, holds.columns(requests.table)), false)).size > 0) held = true;
    for (const one of await blockersOf(requests, source, keys, new Set<string>(), holds)) {
      if (one.onHold) held = true;
      else {
        out.requests.add(one.key);
        out.by.add(one.table.id);
      }
    }
  }
  return held || out.requests.size > 0 ? out : null;
}

/**
 * The class's step for one install: every person's due years, or how many rows
 * they are (`counting`). One person-year failing is counted and stops no other.
 */
export async function sweepLeaveBundles(deps: LeaveBundleDeps, input: LeaveBundleInput): Promise<BundleDone> {
  const out = { count: 0, failed: 0, stays: 0, by: new Set<string>(), years: [] as DueYear[], left: [] as DueYear[] };
  const done = (): BundleDone => ({ ...out, by: [...out.by].sort() });
  const view = await deps.viewFor(input.connectionId);
  if (view === null) return done();
  for (const table of view.model.tables) {
    if (table.leave === undefined || (await deps.appKeyOf(input.connectionId, table.id)) !== input.appKey) continue;
    const rule = table.leave;
    const { db, dialect } = await deps.data(input.connectionId);
    const target = { connectionId: input.connectionId, view, table: view.table(table.id), db, dialect } as unknown as WriteTarget;
    const setup = await readSetup(db as LeaveDb, rule, input.at);
    const people = view.table(rule.tables.people);
    // The year's own rows, which go with the request, keep nothing.
    const own = new Set(['charges', 'entries', 'leaveDays', 'lots', 'balances', 'events', 'runLines', 'sick', 'notes'].map((key) => view.linkTable(rule.tables[key as keyof typeof rule.tables] as string)?.id));
    const requests: LettingGo = { table: target.table, inbound: inboundOf(view, target.table).filter((link) => !own.has(link.table.id)), kept: input.kept, released: (await deps.releases?.(input.connectionId, table.id)) ?? [] };
    const holdsOf = () => holdsNow(deps.meta, view, input.connectionId, input.held, new Map([[people.id, people.primaryKey[0] ?? 'id']]));
    const types = [...setup.types.values()].filter((one) => one.isBalance).map((one) => one.id);
    for (const personId of setup.people.keys()) {
      if (input.pace.late()) return done();
      const started = Date.now();
      const failed = (error: unknown, year?: number): void => {
        out.failed += 1;
        deps.log?.warn({ err: error, connectionId: input.connectionId, personId, year }, 'leave: a closed year was not removed; the next sweep tries again');
      };
      try {
        if (await deps.isSample(target, rule, personId)) continue;
        const current = core.yearOf(todayOf(setup, personId));
        const years = [...new Set((await rowsIn(db as LeaveDb, view.table(rule.tables.balances).id, 'employee_id', [personId], ['year'])).map((row) => Number(row['year'])))].filter((year) => year < current).sort((a, b) => a - b);
        for (const year of years) {
          const began = Date.now();
          const named = `${personId}:${String(year)}`;
          let due = false;
          let last: string | null = null;
          const step = async (tx: LeaveDb): Promise<number> => {
            const kept = keptRows(tx, view, rule, dialect);
            const bundle = await bundleOf(tx, kept, target.table, personId, year, input.cutoff, types);
            due = bundle !== null;
            if (bundle === null) return 0;
            last = bundle.last;
            const by = await keptBy(tx, await holdsOf(), people, personId, requests, bundle);
            if (by !== null) {
              out.stays += by.requests.size;
              for (const one of by.by) out.by.add(one);
              return 0;
            }
            if (input.goes !== undefined && !(await input.goes(named, bundle.last))) return 0;
            return input.counting ? sizeOf(tx, kept, bundle) : deleteBundle(tx, kept, rule, requests, bundle);
          };
          try {
            // Asked under the lock that placing a hold takes: a hold is seen here, or placed after the year went.
            const gone = input.counting ? await step(db as LeaveDb) : await withNamedLocks(target, [personLock(input.connectionId, personId), holdsLock(input.connectionId)], step);
            if (gone > 0) {
              out.count += gone;
              out.years.push({ year: named, last });
              if (!input.counting) await auditRepo(deps.meta).append({ category: 'data', action: 'leave.year.removed', changes: { after: { connectionId: input.connectionId, table: table.id, employeeId: personId, year, rows: gone } }, actorKind: 'system', actorId: null, actorLabel: 'Adminium', ip: null, userAgent: null, requestId: null }, input.at);
            } else if (due) out.left.push({ year: named, last });
          } catch (error) {
            out.left.push({ year: named, last });
            failed(error, year);
          }
          await input.pace.rest(Date.now() - began);
        }
      } catch (error) {
        failed(error);
      }
      await input.pace.rest(Date.now() - started);
    }
  }
  return done();
}
