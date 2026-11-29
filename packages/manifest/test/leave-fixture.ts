// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The smallest app with a valid `leave` word, built from the fixed shape so it
 * can never drift from it: each test breaks one thing.
 */
import { LEAVE_COLUMNS, LEAVE_INITIAL, LEAVE_KEPT_KEYS, LEAVE_MIN, LEAVE_MOVES, LEAVE_NO_PERSON, LEAVE_POST_KEYED, LEAVE_REQUEST_COLUMNS, LEAVE_SETUP_COLUMNS, LEAVE_SETUP_KEYS, LEAVE_STARTS, LEAVE_STATES, LEAVE_UNIQUE_SETS, type LeaveColumnKind, type LeaveKeptKey, type LeaveSetupKey, type LeaveTableKey } from '../src/leave-shape.js';

export type Doc = Record<string, unknown>;

const SNAKE: Partial<Record<LeaveTableKey, string>> = { patternDays: 'pattern_days', leaveDays: 'leave_days', charges: 'leave_day_lots', lots: 'leave_lots', entries: 'leave_entries', balances: 'leave_balances', events: 'request_events', runs: 'period_runs', runLines: 'period_run_lines', expiry: 'expiry_notices', years: 'calendar_years', groups: 'policy_groups', types: 'leave_types', policies: 'leave_policies', blocked: 'blocked_days', limits: 'absence_limits', sick: 'sick_records', notes: 'request_notes', terms: 'employment_terms', patterns: 'work_patterns', people: 'employees' };
export const refOf = (key: LeaveTableKey): string => SNAKE[key] ?? key;

function column(ref: string, kind: LeaveColumnKind): Doc {
  if (ref === 'id') return { ref, type: 'int', role: 'pk' };
  switch (kind) {
    case 'key':
      return { ref, type: 'text', maxLength: 36, nullable: true };
    case 'staff':
      return { ref, type: 'text', maxLength: 36, nullable: true, rules: { staff: true } };
    case 'day':
      return { ref, type: 'date', nullable: true };
    case 'int':
    case 'flag':
      return { ref, type: 'int', nullable: true };
    case 'word':
      return { ref, type: 'text', maxLength: 40, nullable: true };
    case 'text':
      // An expiry notice keeps its words as sent, which run to a few sentences.
      return { ref, type: 'text', maxLength: ref === 'text' ? 1000 : 191, nullable: true };
    case 'time':
      return { ref, type: 'timestamptz', nullable: true };
    case 'json':
      return { ref, type: 'json', nullable: true };
  }
}

const MINE = [{ column: 'person_user_id', identity: true }];

function kept(key: LeaveKeptKey): Doc {
  const columns = Object.entries(LEAVE_COLUMNS[key]).map(([ref, kind]) => {
    const made = column(ref, kind as LeaveColumnKind);
    if (ref === 'post_key') return { ...made, unique: true };
    if ((key === 'charges' || key === 'entries') && ref === 'lot_id') return { ref, type: 'fk', references: refOf('lots'), nullable: false };
    if (key === 'lots' && ref === 'amount') return { ref, type: 'int', default: 0 };
    if (key === 'lots' && ref === 'left') return { ref, type: 'int', default: 0 };
    if (key === 'lots' && ref === 'used') return { ref, type: 'int', default: 0, rules: { rollup: { from: refOf('charges'), via: 'lot_id', sum: 'units', balance: { column: 'left', of: 'amount', minus: ['moved'] }, cap: true } } };
    if (key === 'lots' && ref === 'moved') return { ref, type: 'int', default: 0, rules: { rollup: { from: refOf('entries'), via: 'lot_id', sum: 'out_units' } } };
    if (key === 'covers' && (ref === 'from_day' || ref === 'to_day')) return { ...made, nullable: false };
    return made;
  });
  const unique = LEAVE_UNIQUE_SETS[key];
  return { ref: refOf(key), columns, ...(unique === undefined ? {} : { unique }), ...(key === 'covers' || LEAVE_NO_PERSON.includes(key) ? {} : { belongs: MINE }) };
}

function setup(key: LeaveSetupKey): Doc {
  const wanted: Record<string, LeaveColumnKind> = { id: 'key', ...LEAVE_SETUP_COLUMNS[key] };
  return { ref: refOf(key), columns: Object.entries(wanted).map(([ref, kind]) => column(ref, kind)) };
}

export const requestTable = (): Doc => ({
  ref: 'leave_requests',
  belongs: MINE,
  columns: Object.entries(LEAVE_REQUEST_COLUMNS).map(([ref, kind]) => {
    if (ref === 'status') return { ref, type: 'enum', enum: [...LEAVE_STATES], default: LEAVE_INITIAL };
    if (ref === 'client_key') return { ref, type: 'text', maxLength: 64, nullable: true, unique: true, rules: { retryKey: true } };
    return column(ref, kind as LeaveColumnKind);
  }),
  states: { column: 'status', initial: LEAVE_INITIAL, starts: [...LEAVE_STARTS], moves: Object.fromEntries(LEAVE_STATES.map((state) => [state, [...LEAVE_MOVES[state]]])) },
  leave: { version: 1, tables: Object.fromEntries([...LEAVE_SETUP_KEYS, ...LEAVE_KEPT_KEYS].map((key) => [key, refOf(key)])) },
});

export const leaveTables = (): Doc[] => [requestTable(), ...LEAVE_SETUP_KEYS.map(setup), ...LEAVE_KEPT_KEYS.map(kept)];

export function leaveManifest(over: { tables?: Doc[]; roles?: unknown[]; extra?: Doc; floor?: string } = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'people',
    name: 'People',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.people.desc', fallback: 'Time off.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: over.floor ?? LEAVE_MIN, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'people', label: { 'en-US': 'People' }, order: 1 }],
    requiredSchema: { prefixed: true, tables: over.tables ?? leaveTables() },
    roles: over.roles ?? [{ key: 'staff', name: 'Staff', permissions: ['table:@leave_requests:read', 'table:@leave_requests:create', 'table:@leave_days:read', 'page:@people-leave:view'] }],
    pages: [{ ref: 'people-leave', template: 'page-crud', title: { key: 't.leave', fallback: 'Leave' }, nav: { group: 'people', icon: 'list', order: 1 }, bindings: { rows: 'leave_requests' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
    ...(over.extra ?? {}),
  };
}

export const POST_KEYED = LEAVE_POST_KEYED;
