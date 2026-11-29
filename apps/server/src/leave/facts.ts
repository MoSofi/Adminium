// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the pure leave core needs to know, read from the app's own tables and
 * turned into its plain shapes. Reads only. A whole company's setup is a few
 * hundred rows, read once per write.
 */
import { LEAVE_LIMITED_CODES, leaveCore as core } from '@adminium/manifest';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import type { Row } from '../crud/mask.js';
import { dayOf, instantOf } from '../crud/states.js';
import { booleanOf } from '../crud/write-values.js';
import type { LeaveAccounts, LeaveDb } from './types.js';

export interface LeavePerson {
  id: string;
  /** What a colleague calls them. */
  name: string;
  /** From this day their manager may see a discreet type. */
  managerSince: string | null;
  /** Their last day, once a leaving run has set it. */
  leftOn: string | null;
  userId: string | null;
  managerId: string | null;
  departmentId: string | null;
  locationId: string | null;
  listed: boolean;
  started: string | null;
}

export interface LeaveTerm {
  from: string;
  to: string | null;
  patternId: string;
  share: number;
  locationId: string | null;
}

export interface LeaveTypeFacts {
  id: string;
  code: string;
  isBalance: boolean;
  discreet: boolean;
  needsApproval: boolean;
  /** Blocked days and limits apply. */
  limited: boolean;
}

export interface LeavePolicy {
  id: string;
  version: number;
  thresholdDays: number | null;
  minNoticeDays: number;
  graceDays: number;
  waitDays: number;
}

export interface LeaveWindow {
  id: string;
  departmentId: string | null;
  first: string;
  last: string;
  reason?: string | null;
  places?: number;
  closesOn?: string | null;
}

export interface LeaveSetup {
  now: number;
  people: Map<string, LeavePerson>;
  terms: Map<string, LeaveTerm[]>;
  patternDays: Map<string, { weeks: number; days: { week: number; weekday: core.Weekday; hours: number }[] }>;
  holidays: Map<string, Record<string, { kind: 'holiday' | 'company'; name: string }>>;
  confirmed: Map<string, Set<number>>;
  zones: Map<string, string>;
  groupOfLocation: Map<string, string | null>;
  presets: Map<string, core.LeavePreset | null>;
  policies: Map<string, LeavePolicy[]>;
  policyDays: Map<string, string>;
  types: Map<string, LeaveTypeFacts>;
  blocked: LeaveWindow[];
  limits: LeaveWindow[];
}

const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const whole = (value: unknown, fallback = 0): number => {
  const number = Number(value);
  return value === null || value === undefined || value === '' || !Number.isFinite(number) ? fallback : number;
};
const read = (db: LeaveDb, table: string): Promise<Row[]> => db.selectFrom(table as never).selectAll().execute() as Promise<Row[]>;

/** The preset a group names, on the group's own days a year (never below its country's floor); a blank policy has none. */
export function presetOf(key: string | null, daysPerYear: number | null): core.LeavePreset | null {
  if (key === 'england-wales') return core.englandWalesWith(daysPerYear);
  if (key === 'germany') return core.germanyWith(daysPerYear);
  if (key === 'us') return core.unitedStates(daysPerYear);
  if (key === 'france') return core.franceWith(daysPerYear);
  if (key === 'denmark') return core.denmarkWith(daysPerYear);
  if (key === 'czechia') return core.czechiaWith(daysPerYear);
  return null;
}

/** Everything but the person's own leave rows. */
export async function readSetup(db: LeaveDb, rule: TableLeaveRule, now: number): Promise<LeaveSetup> {
  const t = rule.tables;
  // One after another: on a transaction these share one connection.
  const loaded: Row[][] = [];
  for (const table of [t.people, t.employment, t.terms, t.patterns, t.patternDays, t.positions, t.locations, t.days, t.years, t.groups, t.types, t.policies, t.blocked, t.limits]) loaded.push(await read(db, table));
  const [people, employment, terms, patterns, patternDays, positions, locations, days, years, groups, types, policies, blocked, limits] = loaded as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];

  const departmentOf = new Map(positions.map((row) => [String(row['id']), text(row['department_id'])]));
  const startedOf = new Map(employment.map((row) => [String(row['employee_id']), dayOf(row['start_date'])]));
  const setup: LeaveSetup = {
    now,
    people: new Map(
      people.map((row) => {
        const id = String(row['id']);
        const position = text(row['position_id']);
        return [id, { id, name: text(row['preferred_name']) ?? text(row['name']) ?? '', managerSince: dayOf(row['manager_since']), leftOn: dayOf(row['left_on']), userId: text(row['user_id']), managerId: text(row['manager_id']), departmentId: position === null ? null : (departmentOf.get(position) ?? null), locationId: text(row['location_id']), listed: booleanOf(row['listed']) === true, started: startedOf.get(id) ?? null }];
      }),
    ),
    terms: new Map(),
    patternDays: new Map(patterns.map((row) => [String(row['id']), { weeks: Math.max(1, whole(row['weeks'], 1)), days: [] }])),
    holidays: new Map(),
    confirmed: new Map(),
    zones: new Map(locations.map((row) => [String(row['id']), text(row['time_zone']) ?? 'UTC'])),
    groupOfLocation: new Map(locations.map((row) => [String(row['id']), text(row['policy_group_id'])])),
    presets: new Map(groups.map((row) => [String(row['id']), presetOf(text(row['preset']), row['days_per_year'] === null || row['days_per_year'] === undefined ? null : whole(row['days_per_year']))])),
    policies: new Map(),
    policyDays: new Map(),
    types: new Map(
      types.map((row) => {
        const code = text(row['code']) ?? '';
        return [String(row['id']), { id: String(row['id']), code, isBalance: row['kind'] === 'balance', discreet: row['visibility'] === 'discreet', needsApproval: booleanOf(row['needs_approval']) !== false, limited: LEAVE_LIMITED_CODES.includes(code) }];
      }),
    ),
    blocked: blocked.flatMap((row) => {
      const [first, last] = [dayOf(row['first_day']), dayOf(row['last_day'])];
      return first === null || last === null ? [] : [{ id: String(row['id']), departmentId: text(row['department_id']), first, last, reason: text(row['reason']) }];
    }),
    limits: limits.flatMap((row) => {
      const [first, last] = [dayOf(row['first_day']), dayOf(row['last_day'])];
      return first === null || last === null ? [] : [{ id: String(row['id']), departmentId: text(row['department_id']), first, last, places: whole(row['places']), closesOn: dayOf(row['requests_close_on']) }];
    }),
  };
  for (const row of terms) {
    const from = dayOf(row['valid_from']);
    if (from === null) continue;
    const id = String(row['employee_id']);
    setup.terms.set(id, [...(setup.terms.get(id) ?? []), { from, to: dayOf(row['valid_to']), patternId: String(row['pattern_id']), share: whole(row['share'], 1000), locationId: text(row['location_id']) }]);
  }
  for (const list of setup.terms.values()) list.sort((a, b) => (a.from < b.from ? -1 : 1));
  for (const row of patternDays) {
    const held = setup.patternDays.get(String(row['pattern_id']));
    if (held !== undefined) held.days.push({ week: whole(row['week'], 1), weekday: String(row['weekday']) as core.Weekday, hours: whole(row['hours']) });
  }
  for (const row of days) {
    const location = String(row['location_id']);
    const day = dayOf(row['day']);
    if (day === null) continue;
    const held = setup.holidays.get(location) ?? {};
    const kind = row['kind'] === 'company' ? 'company' : 'holiday';
    // A public holiday wins over a company day on the same date: nobody works it, so no closure takes it from their leave.
    if (kind === 'company' && held[day]?.kind === 'holiday') continue;
    held[day] = { kind, name: text(row['name']) ?? '' };
    setup.holidays.set(location, held);
  }
  for (const row of years) {
    if (instantOf(row['confirmed_at']) === null) continue;
    const location = String(row['location_id']);
    setup.confirmed.set(location, (setup.confirmed.get(location) ?? new Set()).add(whole(row['year'])));
  }
  for (const row of policies) {
    const group = text(row['policy_group_id']);
    const from = dayOf(row['valid_from']);
    if (group === null || from === null) continue;
    const id = String(row['id']);
    setup.policyDays.set(id, from);
    setup.policies.set(group, [...(setup.policies.get(group) ?? []), { id, version: whole(row['version']), thresholdDays: row['threshold_days'] === null || row['threshold_days'] === undefined ? null : whole(row['threshold_days']), minNoticeDays: whole(row['min_notice_days'], 90), graceDays: whole(row['grace_days'], 14), waitDays: whole(row['wait_days'], 2) }]);
  }
  return setup;
}

/** A location's day now. A person with none reads UTC. */
export function todayOf(setup: LeaveSetup, personId: string): string {
  const location = setup.people.get(personId)?.locationId ?? null;
  return core.dayInZone(setup.now, (location === null ? undefined : setup.zones.get(location)) ?? 'UTC');
}

/** The terms in the core's shape: each with its own pattern, whose alternating weeks count from the term's first day. */
function workOf(setup: LeaveSetup, personId: string): { terms: core.WorkTerm[]; patterns: Record<string, core.WorkPattern> } {
  const patterns: Record<string, core.WorkPattern> = {};
  const terms = (setup.terms.get(personId) ?? []).map((term) => {
    const key = `${term.patternId}@${term.from}`;
    const held = setup.patternDays.get(term.patternId);
    const base = held === undefined || held.days.some((one) => one.week === 0) ? 0 : 1;
    const weeks: Partial<Record<core.Weekday, number>>[] = Array.from({ length: held?.weeks ?? 1 }, () => ({}));
    for (const one of held?.days ?? []) {
      const week = weeks[one.week - base];
      if (week !== undefined && one.hours > 0) week[one.weekday] = one.hours * 60;
    }
    patterns[key] = { weeks, anchor: term.from };
    return { from: term.from, to: term.to, pattern: key };
  });
  return { terms, patterns };
}

/** What the day count reads for one person: their holidays follow the location of the term each day falls in. */
export function countFactsOf(setup: LeaveSetup, personId: string): core.CountFacts {
  const person = setup.people.get(personId);
  const home = person?.locationId ?? null;
  const list = setup.terms.get(personId) ?? [];
  const placeOf = (term: LeaveTerm): string | null => term.locationId ?? home;
  const places = [...new Set([home, ...list.map(placeOf)].filter((one): one is string => one !== null))];
  const holidays: Record<string, { kind: 'holiday' | 'company'; name: string }> = {};
  for (const place of places) {
    for (const [day, holiday] of Object.entries(setup.holidays.get(place) ?? {})) {
      const term = core.termOn(list.map((one) => ({ ...one, pattern: one.patternId })), day);
      if ((term === undefined ? home : (term.locationId ?? home)) === place) holidays[day] = holiday;
    }
  }
  // A year counts as confirmed only where every location the person works from in it has confirmed it.
  const years = new Set(places.flatMap((place) => [...(setup.confirmed.get(place) ?? [])]));
  const confirmedYears = new Set(
    [...years].filter((year) => {
      const within = list.filter((term) => term.from <= core.yearEnd(year) && (term.to === null || term.to >= core.yearStart(year)));
      const needed = within.length === 0 ? (home === null ? [] : [home]) : within.map(placeOf).filter((one): one is string => one !== null);
      return needed.every((place) => setup.confirmed.get(place)?.has(year) === true);
    }),
  );
  return { ...workOf(setup, personId), holidays, confirmedYears };
}

/** Whether a day is one the person works. */
export function isWorking(setup: LeaveSetup, personId: string, day: string): boolean {
  return core.isWorkingDay(countFactsOf(setup, personId), day);
}

/** The group a person's rules come from. */
export function groupOf(setup: LeaveSetup, personId: string): string | null {
  const location = setup.people.get(personId)?.locationId ?? null;
  return location === null ? null : (setup.groupOfLocation.get(location) ?? null);
}

/** The policy in force on a day: the newest version already begun. */
export function policyOn(setup: LeaveSetup, personId: string, day: string): LeavePolicy | null {
  const group = groupOf(setup, personId);
  if (group === null) return null;
  const inForce = (setup.policies.get(group) ?? []).filter((policy) => (setup.policyDays.get(policy.id) ?? '') <= day);
  return inForce.sort((a, b) => b.version - a.version)[0] ?? null;
}

export function presetFor(setup: LeaveSetup, personId: string): core.LeavePreset | null {
  const group = groupOf(setup, personId);
  return group === null ? null : (setup.presets.get(group) ?? null);
}

/** The lots a year would open with, for a type that is granted: annual leave. */
export function lotsToOpen(setup: LeaveSetup, personId: string, type: LeaveTypeFacts, year: number, lastDay?: string | null): (core.LotPlan & { postKey: string })[] {
  if (type.code !== 'annual') return [];
  const person = setup.people.get(personId);
  const preset = presetFor(setup, personId);
  const terms = setup.terms.get(personId) ?? [];
  if (person === undefined || preset === null || terms.length === 0) return [];
  const started = person.started ?? terms[0]!.from;
  // Nothing is earned after somebody's last day.
  return preset.lotsFor({ started, lastDay: lastDay === undefined ? person.leftOn : lastDay, terms: terms.map((term) => ({ from: term.from, to: term.to, share: term.share })) }, year).map((lot) => ({
    ...lot,
    postKey: `grant:${personId}:${type.id}:${String(year)}:${lot.usableFrom}:${lot.tier ?? 'none'}`,
  }));
}

/** The windows of a list that a person's team, or the whole company, is held to, and that any of these days falls in. */
export function windowsTouching(list: readonly LeaveWindow[], departmentId: string | null, days: readonly string[]): LeaveWindow[] {
  return list.filter((one) => (one.departmentId === null || one.departmentId === departmentId) && days.some((day) => one.first <= day && day <= one.last));
}

/** The core's picture of who may decide, on what is true now. */
export function deciderFacts(setup: LeaveSetup, accounts: LeaveAccounts, covers: readonly core.DeciderCover[], isAway: (personId: string, day: string) => boolean, waitDays?: number): core.DeciderFacts {
  const people = new Map<string, core.DeciderPerson>(
    [...setup.people.values()].map((person) => [person.id, { id: person.id, active: person.userId !== null && accounts.active.has(person.userId), managerId: person.managerId, isHr: person.userId !== null && accounts.hr.has(person.userId) }]),
  );
  return { people, covers, isAway, isWorking: (id, day) => isWorking(setup, id, day), todayOf: (id) => todayOf(setup, id), waitDays };
}

/** The lots a year nobody has opened would start with, never saved. */
export const virtualYear = (setup: LeaveSetup, personId: string, type: LeaveTypeFacts) => (year: number): core.StateLot[] =>
  lotsToOpen(setup, personId, type, year).map((lot, index) => ({ id: `virtual:${String(year)}:${String(index)}`, kind: 'grant', year, tier: lot.tier, from: lot.usableFrom, date: lot.expiresOn, state: 'open', amount: lot.amount, earn: lot.earn ?? null }));
