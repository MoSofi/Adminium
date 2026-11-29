// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A small company with leave, installed through the routes on a real database:
 * Max manages Ann and Bob; Hana is HR; Sheffield's calendar is confirmed for
 * 2026 and 2027; the clock is pinned to Tuesday 17 November 2026.
 */
import { LEAVE_TEAM_MIN } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';

import type { TableLeaveRule } from '../src/connections/effective-schema.js';
import type { WriteTarget } from '../src/crud/write-context.js';
import { withNamedLocks } from '../src/crud/capacity/locks.js';
import { NO_CURRENCY, settleChain } from '../src/crud/write-service.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import type { ApplyContext } from '../src/leave/apply.js';
import { policyOn, readSetup, todayOf } from '../src/leave/facts.js';
import { personLock } from '../src/leave/locks.js';
import { keptRows } from '../src/leave/rows.js';
import type { LeaveDb } from '../src/leave/types.js';

import { leaveManifest, leaveTables, refOf, type Doc } from '../../../packages/manifest/test/leave-fixture.js';
import type { Dialect, WholeServer } from './whole-server.helpers.js';
import { wholeServer } from './whole-server.helpers.js';

export const LEAVE_NOW = Date.UTC(2026, 10, 17, 9, 40);
export const TYPE = { annual: 1, sick: 2, unpaid: 3, toil: 4, parental: 5 } as const;
export const PERSON = { max: 1, ann: 2, bob: 3, hana: 4 } as const;

const fk = (ref: string, references: string, nullable = true): Doc => ({ ref, type: 'fk', references, nullable });
const columnsOf = (table: Doc) => table['columns'] as Doc[];
const swap = (table: Doc, ...next: Doc[]): Doc => ({ ...table, columns: columnsOf(table).map((column) => next.find((one) => one['ref'] === column['ref']) ?? column) });

function tables(): Doc[] {
  return leaveTables().map((table) => {
    switch (table['ref']) {
      case 'leave_requests':
        return swap(table, fk('employee_id', 'employees', false), fk('leave_type_id', 'leave_types', false), { ref: 'first_day', type: 'date' }, { ref: 'last_day', type: 'date' }, { ref: 'person_user_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true, copy: { via: 'employee_id', from: 'user_id', mode: 'always' } } });
      case 'employees':
        return swap(table, { ref: 'user_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } }, fk('manager_id', 'employees'), fk('position_id', refOf('positions')), fk('location_id', refOf('locations')), { ref: 'listed', type: 'bool', default: true });
      case refOf('employment'):
        return swap(table, fk('employee_id', 'employees', false));
      case refOf('terms'):
        return swap(table, fk('employee_id', 'employees', false), fk('pattern_id', refOf('patterns'), false));
      case refOf('patternDays'):
        return swap(table, fk('pattern_id', refOf('patterns'), false));
      case refOf('notes'):
        return swap(table, fk('request_id', 'leave_requests'));
      default:
        return table;
    }
  });
}

const grants = (...refs: string[]) => refs.map((ref) => `table:@${ref}:read`);

export function leaveAppManifest(): Doc {
  const readable = ['employees', 'leave_requests', 'leave_days', 'leave_lots', 'leave_balances', 'leave_types', 'request_notes'];
  return leaveManifest({
    tables: tables(),
    roles: [
      { key: 'staff', name: 'Staff', permissions: [...grants(...readable), 'table:@leave_requests:create', 'table:@request_notes:create', 'page:@people-leave:view'] },
      { key: 'hr', name: 'HR', permissions: [...grants(...readable, 'sick_records', 'request_events', 'period_runs'), 'table:@leave_requests:create', 'page:@people-leave:view'] },
    ],
  });
}

/** The same company with its mail: each notice kind has a template, and goes to the person's work address. */
export function leaveMailManifest(): Doc {
  const manifest = leaveAppManifest();
  const required = manifest['requiredSchema'] as { tables: Doc[] };
  const kinds = ['leave-asked', 'leave-sick-reported', 'leave-sick-ended', 'leave-expiry'];
  required.tables = required.tables.map((table) => (table['ref'] === 'employees' ? { ...table, columns: [...columnsOf(table), { ref: 'work_email', type: 'text', maxLength: 254, nullable: true }] } : table));
  required.tables.push({
    ref: 'outbox_messages',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'kind', type: 'enum', enum: kinds },
      { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
      { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
      fk('notice_id', 'notices'),
      fk('expiry_id', 'expiry_notices'),
      { ref: 'body_override', type: 'text', maxLength: 1000, nullable: true },
      fk('employee_id', 'employees'),
      { ref: 'error', type: 'text', maxLength: 200, nullable: true },
      { ref: 'sent_at', type: 'timestamptz', nullable: true },
      { ref: 'relay_accepted_at', type: 'timestamptz', nullable: true },
    ],
  });
  manifest['outbox'] = {
    table: 'outbox_messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at', bodyOverride: 'body_override', relayAcceptedAt: 'relay_accepted_at' },
    links: { notice: 'notice_id', expiry: 'expiry_id', person: 'employee_id' },
    recipient: { via: 'employee_id', table: 'employees', email: 'work_email', name: 'work_email' },
    kinds: Object.fromEntries(kinds.map((kind) => [kind, `people-${kind}`])),
    classes: Object.fromEntries(kinds.map((kind) => [kind, 'service'])),
  };
  manifest['emailTemplates'] = kinds.map((kind) => ({ key: `people-${kind}`, name: kind, locales: { 'en-US': { subject: 'Time off', blocks: [{ block: 'email.text', data: { text: 'Somebody asked for time off.' } }] } } }));
  return manifest;
}

/** Somebody beyond the four, after their manager in the list. */
export interface ExtraPerson {
  id: number;
  who: string;
  manager: number | null;
  position?: number;
  roles?: readonly string[];
}

export type LeaveWorld = WholeServer & { real: (ref: string) => string; ask: (who: string, values: Record<string, unknown>) => ReturnType<WholeServer['make']> };

/** The company with its people door, as the app declares it: invitations, links, and when access ends. */
export function leavePeopleDoorManifest(): Doc {
  const doc = leaveMailManifest();
  const required = doc['requiredSchema'] as { tables: Doc[] };
  required.tables = required.tables.map((table) => {
    if (table['ref'] !== 'employees') return table;
    const others = ((table['belongs'] as Doc[] | undefined) ?? []).filter((way) => way['column'] !== 'user_id');
    return { ...table, belongs: [...others, { column: 'user_id', identity: true }], columns: (table['columns'] as Doc[]).map((column) => (column['ref'] === 'user_id' ? { ...column, unique: true } : column)) };
  });
  doc['staffAccounts'] = {
    table: 'employees',
    identity: 'user_id',
    address: 'work_email',
    start: { table: refOf('employment'), via: 'employee_id', column: 'start_date' },
    zone: { via: 'location_id', table: refOf('locations'), column: 'time_zone' },
  };
  const roles = doc['roles'] as Doc[];
  const staff = roles.find((role) => role['key'] === 'staff')!;
  doc['roles'] = [
    ...roles.map((role) => (role['key'] === 'hr' ? { ...role, permissions: [...(role['permissions'] as string[]), 'people:@:manage'] } : role)),
    { key: 'employee', name: 'Employee', screensOnly: true, invitedByApp: 'from-start', permissions: (staff['permissions'] as string[]).filter((grant) => grant.endsWith(':read') || grant.startsWith('page:')) },
  ];
  return doc;
}

/** A company with mail that also declares the weekly team note's (`leave-weekly`): its words come with it. */
export function withWeeklyMail(doc: Doc): Doc {
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const outbox = tables.find((table) => table['ref'] === 'outbox_messages')!;
  outbox['columns'] = (outbox['columns'] as Doc[]).map((column) => (column['ref'] === 'kind' ? { ...column, enum: [...(column['enum'] as string[]), 'leave-weekly'] } : column));
  const box = doc['outbox'] as Doc;
  box['kinds'] = { ...(box['kinds'] as Doc), 'leave-weekly': 'people-leave-weekly' };
  box['classes'] = { ...(box['classes'] as Doc), 'leave-weekly': 'service' };
  (doc['emailTemplates'] as Doc[]).push({ key: 'people-leave-weekly', name: 'leave-weekly', locales: { 'en-US': { subject: 'Your weekly team note', blocks: [{ block: 'email.text', data: { text: 'Who is away next week.' } }] } } });
  return doc;
}

/** A company that keeps a settings row whose `absence_by_team_on` switches the absence-by-team report on (off at first). */
export function withTeamReportSwitch(doc: Doc): Doc {
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  tables.push({ ref: 'settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'absence_by_team_on', type: 'bool', default: false }] });
  const requests = tables.find((table) => table['ref'] === 'leave_requests')!;
  requests['leave'] = { ...(requests['leave'] as Doc), absenceByTeam: { table: 'settings', column: 'absence_by_team_on' } };
  doc['compatibility'] = { ...(doc['compatibility'] as Doc), minAdminiumVersion: LEAVE_TEAM_MIN };
  return doc;
}

/** HR sees the requests' personal columns, as the app gives it: without that, the leave figures are refused to HR too. */
export function withHrReadPii(doc: Doc): Doc {
  doc['roles'] = (doc['roles'] as { key: string; permissions: string[] }[]).map((role) => (role.key === 'hr' ? { ...role, permissions: [...role.permissions, 'table:@leave_requests:read_pii'] } : role));
  return doc;
}

/** The company, on this engine. */
export async function leaveWorld(dialect: Dialect, manifest: Doc = leaveAppManifest(), files?: Record<string, string>, meta?: MetaDb, extra: readonly ExtraPerson[] = [], clock: () => number = () => LEAVE_NOW): Promise<LeaveWorld> {
  const s = await wholeServer(dialect, manifest, { people: { max: ['staff'], ann: ['staff'], bob: ['staff'], hana: ['staff', 'hr'], ...Object.fromEntries(extra.map((one) => [one.who, [...(one.roles ?? ['staff'])]])) }, compose: { leaveClock: clock }, ...(files === undefined ? {} : { files }), ...(meta === undefined ? {} : { meta }) });
  const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
  const yes = dialect === 'postgres' ? 'true' : '1';
  const at = "'2026-01-01 00:00:00'";
  const insert = (ref: string, columns: string, rows: string[]) => s.rows(`INSERT INTO ${real(ref)} (${columns}) VALUES ${rows.join(', ')}`);
  await insert(refOf('groups'), 'id, preset', ["(1, 'england-wales')"]);
  await insert(refOf('locations'), 'id, time_zone, policy_group_id', ["(1, 'Europe/London', '1')"]);
  await insert(refOf('positions'), 'id, department_id', ["(1, '10')", "(2, '20')"]);
  await insert(refOf('policies'), 'id, policy_group_id, version, valid_from, threshold_days, min_notice_days, grace_days, wait_days', ["(1, '1', 1, '2026-01-01', 5, 90, 14, 2)"]);
  await insert(refOf('types'), 'id, code, kind, visibility, needs_approval', ["(1, 'annual', 'balance', 'as booked', 1)", "(2, 'sick', 'tracked', 'discreet', 0)", "(3, 'unpaid', 'tracked', 'as booked', 1)", "(4, 'toil', 'balance', 'as booked', 1)", "(5, 'parental', 'tracked', 'discreet', 1)"]);
  await insert(refOf('years'), 'id, location_id, year, confirmed_at', [`(1, '1', 2026, ${at})`, `(2, '1', 2027, ${at})`]);
  await insert(refOf('days'), 'id, location_id, day, name, kind', ["(1, '1', '2026-12-25', 'Christmas Day', 'holiday')"]);
  await insert(refOf('patterns'), 'id, weeks', ['(1, 1)']);
  await insert(refOf('patternDays'), 'id, pattern_id, week, weekday, hours', ['mon', 'tue', 'wed', 'thu', 'fri'].map((day, i) => `(${String(i + 1)}, 1, 1, '${day}', 8)`));
  const person = (id: number, who: string, manager: number | null, position: number) => `(${String(id)}, '${who[0]!.toUpperCase()}${who.slice(1)}', '${s.ids[who]!}', ${manager === null ? 'NULL' : String(manager)}, '2020-01-01', ${String(position)}, 1, ${yes})`;
  await insert('employees', 'id, name, user_id, manager_id, manager_since, position_id, location_id, listed', [person(1, 'max', null, 1)]);
  await insert('employees', 'id, name, user_id, manager_id, manager_since, position_id, location_id, listed', [person(2, 'ann', 1, 1), person(3, 'bob', 1, 1), person(4, 'hana', null, 2)]);
  for (const one of extra) await insert('employees', 'id, name, user_id, manager_id, manager_since, position_id, location_id, listed', [person(one.id, one.who, one.manager, one.position ?? 2)]);
  for (const id of [...Object.values(PERSON), ...extra.map((one) => one.id)]) {
    await insert(refOf('employment'), 'id, employee_id, start_date, status', [`(${String(id)}, ${String(id)}, '2020-01-01', 'active')`]);
    await insert(refOf('terms'), 'id, employee_id, valid_from, pattern_id, share', [`(${String(id)}, ${String(id)}, '2020-01-01', 1, 1000)`]);
  }
  return { ...s, real, ask: (who, values) => s.make(who, 'leave_requests', values) };
}

/** A week's annual leave of Ann's, or whatever a test changes. */
export const asking = (over: Record<string, unknown> = {}): Record<string, unknown> => ({ employee_id: PERSON.ann, leave_type_id: TYPE.annual, first_day: '2026-12-07', last_day: '2026-12-09', ...over });

/** The company with who a door has to tell apart: Cora is Max's manager, Nia manages Ned and can cover for Max. */
export const DOOR_PEOPLE: readonly ExtraPerson[] = [{ id: 5, who: 'cora', manager: null }, { id: 6, who: 'nia', manager: null }, { id: 7, who: 'ned', manager: 6 }];

export async function leaveDoorWorld(dialect: Dialect, manifest: Doc = leaveAppManifest(), more: readonly ExtraPerson[] = [], clock: () => number = () => LEAVE_NOW): Promise<LeaveWorld> {
  const w = await leaveWorld(dialect, manifest, undefined, undefined, [...DOOR_PEOPLE, ...more], clock);
  await w.rows(`UPDATE ${w.real('employees')} SET manager_id = 5 WHERE id = 1`);
  return w;
}

/** The write target the leave code runs on, as a route builds it. */
export async function leaveTarget(w: LeaveWorld, dialect: Dialect): Promise<{ target: WriteTarget; rule: TableLeaveRule }> {
  const view = await loadSnapshotView(w.meta, w.connectionId);
  const table = view.table(w.t('leave_requests'));
  const { db } = await w.manager.data(w.connectionId);
  return { target: { connectionId: w.connectionId, view, table, db, dialect } as unknown as WriteTarget, rule: table.table!.leave! };
}

/** One person's write context, on a transaction a test holds, with the service's own settle. */
export async function inPersonTransaction<T>(w: LeaveWorld, dialect: Dialect, personId: number, run: (ctx: ApplyContext) => Promise<T>, typeId: number = TYPE.annual, now: number = LEAVE_NOW): Promise<T> {
  const { target, rule } = await leaveTarget(w, dialect);
  return withNamedLocks(target, [personLock(w.connectionId, String(personId))], async (db) => {
    const setup = await readSetup(db as LeaveDb, rule, now);
    const id = String(personId);
    const today = todayOf(setup, id);
    return run({ target: { ...target, db: db as LeaveDb }, rule, kept: keptRows(db as LeaveDb, target.view, rule, dialect), setup, personId: id, userId: setup.people.get(id)!.userId, type: setup.types.get(String(typeId))!, policy: policyOn(setup, id, today), today, at: new Date(now).toISOString(), settle: (starts) => settleChain(db as LeaveDb, dialect, starts, NO_CURRENCY, { cap: 'strict' }) });
  });
}

/** Every request and what it wrote, gone: the people and the setup stay. */
export async function clearLeave(w: LeaveWorld): Promise<void> {
  for (const ref of ['period_run_lines', 'period_runs', 'expiry_notices', 'request_notes', 'sick_records', 'leave_day_lots', 'leave_entries', 'request_events', 'notices', 'leave_days', 'leave_balances', 'leave_lots', 'leave_requests', 'covers']) await w.rows(`DELETE FROM ${w.real(ref)}`);
}

/** Puts somebody away today, on approved leave with no request of its own to count against. */
export const awayToday = (w: LeaveWorld, person: number, who: string): Promise<unknown> =>
  w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(person)}', '${w.ids[who]!}', '${String(TYPE.annual)}', '2026-11-17', 'am', 500, 1, 'approved', 'leave')`);
