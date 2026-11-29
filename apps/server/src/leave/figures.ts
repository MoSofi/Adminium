// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE FIGURES: what the Overview reads, worked out once from the leave
 * rows for the whole company, and what Get started checks before anyone signs
 * in. Reads only.
 *
 * What they never say: a person's leave type, a sickness, a ranking of anyone.
 * A team's figure is annual leave alone, and a team of fewer than five people
 * gets no figure at all; when exactly one team is that small, the next
 * smallest is held back too, so the company's total less the others cannot
 * give it away. Each figure counts a person once: in a week, approved wins
 * over waiting.
 *
 * Who may read them is the caller's to decide (`widget-data/leave-figures.ts`,
 * the `setup` route): this file holds no door.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import { labelColumnFor } from '../crud/labels.js';
import type { Row } from '../crud/mask.js';
import type { WriteTarget } from '../crud/write-context.js';
import { sameValue } from '../crud/write-values.js';
import { AppError } from '../errors.js';
import { deciderRequestOf, loadDoor, type DoorFacts } from './door-facts.js';
import { todayOf, type LeavePerson } from './facts.js';
import type { LeaveFigureSet, LeaveSetupFigures, LeaveTeam, LeaveTeamReport, LeaveWeek, NeedsYouLine, SetupGap } from './figure-types.js';
import type { Periods } from './periods/api.js';
import type { LeaveDeps } from './types.js';

/** A group of fewer people than this gets no figure: nobody is singled out by a figure of a group that small. */
export const SMALL_GROUP = 5;
/** How many whole weeks "Coming up" shows, from next Monday. */
export const COMING_WEEKS = 6;
/** How far ahead a first or a last day is something HR needs to know about. */
export const NEEDS_YOU_DAYS = 14;
/** How many people a gap of Get started names; the count is always whole. */
export const SETUP_NAMED = 50;
export type { LeaveFigureSet, LeaveSetupFigures, LeaveTeam, LeaveTeamReport, LeaveTiles, LeaveWeek, NeedsYouLine, SetupGap } from './figure-types.js';

/** Who decides a request when it waits at HR. */
const AT_HR: ReadonlySet<core.DeciderWhy> = new Set(['hr-step', 'top', 'manager-away-hr', 'discreet-hr']);
const PAGE = 500;

const days = (units: number): number => units / core.UNITS_PER_DAY;
const onBooks = (person: LeavePerson, today: string): boolean => person.leftOn === null || person.leftOn >= today;
const mondayOf = (day: string): string => {
  const back = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(core.weekdayOf(day));
  return core.addDays(day, -back);
};

/** What each row of a linked table is called, where the reader's view gives the table a label column. */
async function labelsOf(target: WriteTarget, from: ResolvedTable, column: string): Promise<Map<string, string>> {
  const link = from.table?.columns.find((one) => one.name === column)?.references;
  if (link === undefined || link === null) return new Map();
  const linked = target.view.linkTable(link.tableId);
  const label = linked === null ? null : labelColumnFor(target.view, linked);
  if (linked === null || label === null) return new Map();
  const rows = (await target.db.selectFrom(linked.id as never).select([link.column, label] as never).execute()) as Row[];
  return new Map(rows.filter((row) => row[label] !== null && row[label] !== undefined && String(row[label]) !== '').map((row) => [String(row[link.column]), String(row[label])]));
}

/**
 * Who decides, for the figures: the people rows, not who can sign in. A person
 * on the books who has started is here to decide (a sample person holds no
 * account that signs in, and still manages whom the employee links say), and
 * is HR when their linked user holds the app's HR role. The door, the card and
 * the verbs keep the accounts: there a decision is somebody's to make now.
 */
function peopleRowsFacts(door: Pick<DoorFacts, 'setup' | 'facts' | 'accounts'>): core.DeciderFacts {
  const people = new Map<string, core.DeciderPerson>(
    [...door.setup.people.values()].map((person) => {
      const today = todayOf(door.setup, person.id);
      const active = onBooks(person, today) && (person.started === null || person.started <= today);
      return [person.id, { id: person.id, active, managerId: person.managerId, isHr: person.userId !== null && door.accounts.hr.has(person.userId) }];
    }),
  );
  return { ...door.facts, people };
}

/** Teams in a fixed order, never by their figures; the small ones, and the next smallest when one alone is small, hold theirs back. */
export function smallGroupsDropped(teams: readonly (LeaveTeam & { days: number })[]): LeaveFigureSet['teams'] {
  const ordered = [...teams].sort((a, b) => core.compareIds(a.key, b.key));
  const small = new Set(ordered.filter((team) => team.people < SMALL_GROUP).map((team) => team.key));
  if (small.size === 1) {
    const next = ordered.filter((team) => !small.has(team.key)).sort((a, b) => a.people - b.people || core.compareIds(a.key, b.key))[0];
    if (next !== undefined) small.add(next.key);
  }
  return {
    shown: ordered.filter((team) => !small.has(team.key)),
    withheld: ordered.filter((team) => small.has(team.key)).map(({ key, label, people }) => ({ key, label, people })),
  };
}

/** The longest period the absence-by-team report reads: a leave year, a leap day included. */
export const TEAM_REPORT_MAX_DAYS = 366;

/**
 * The absence-by-team report, or the Overview's figure by team, asked while
 * the install has them switched off: one switch for both, and the same words.
 */
export class TeamReportOffError extends AppError {
  override readonly name = 'TeamReportOffError';

  constructor() {
    super(403, 'LEAVE_TEAM_REPORT_OFF', 'The absence by team report is switched off. It can be switched on in Settings.');
  }
}

/**
 * Whether the install has switched the absence-by-team report on: the
 * setting the leave word names, yes on every row of its table (a settings
 * table has one). No setting named, no row, a column that is gone: off.
 */
export async function absenceByTeamOn(target: Pick<WriteTarget, 'db' | 'view'>, rule: TableLeaveRule): Promise<boolean> {
  const at = rule.absenceByTeam;
  if (at === undefined) return false;
  let table: ResolvedTable;
  try {
    table = target.view.table(at.table);
  } catch {
    return false;
  }
  if (!table.columns.has(at.column)) return false;
  const rows = (await target.db.selectFrom(table.id as never).select(at.column as never).limit(50).execute()) as Row[];
  return rows.length > 0 && rows.every((row) => sameValue(true, row[at.column]));
}

export function createLeaveFigures(deps: LeaveDeps, periods: () => Periods | undefined) {
  return {
    /**
     * The Overview's figures, for the company's `today` (its own clock) and a
     * leave year. Sample people are in them: the sample is what a demo shows.
     * Only what can be acted on leaves them out of the badge (`sample: true`).
     */
    async figureSet(target: WriteTarget, rule: TableLeaveRule, input: { today: string; year: number }): Promise<LeaveFigureSet> {
      const { today, year } = input;
      const door = await loadDoor(target.db, target, rule, '', deps);
      const { setup, kept } = door;
      const isSample = await door.samples();
      const people = [...setup.people.values()].filter((one) => onBooks(one, today));
      const here = new Set(people.map((one) => one.id));
      const annual = new Set([...setup.types.values()].filter((type) => type.code === 'annual').map((type) => type.id));

      // The days: the year's, and the weeks coming up (which may run into the next).
      const firstWeek = core.addDays(mondayOf(today), 7);
      const lastWeekDay = core.addDays(firstWeek, COMING_WEEKS * 7 - 1);
      const span = await kept.liveBetween(core.earlierDay(core.yearStart(year), today), core.laterDay(core.yearEnd(year), lastWeekDay));
      const ofPeople = span.filter((row) => here.has(row.employeeId));

      let [taken, booked, pending] = [0, 0, 0];
      const months = new Map<string, number>();
      const teamDays = new Map<string, number>();
      for (const row of ofPeople) {
        if (!annual.has(row.typeId) || core.yearOf(row.day) !== year) continue;
        // The one rule: the morning of today has been taken, its afternoon is still ahead.
        const standing = core.dayStanding({ day: row.day, part: row.part === 'pm' ? 'pm' : 'am', state: row.state }, today);
        if (standing === 'pending') {
          pending += row.units;
          continue;
        }
        if (standing === 'booked') {
          booked += row.units;
          continue;
        }
        // Taken includes a public holiday charged to a part-timer: it is spent leave.
        taken += row.units;
        const month = `${row.day.slice(0, 7)}-01`;
        months.set(month, (months.get(month) ?? 0) + row.units);
        const team = setup.people.get(row.employeeId)?.departmentId ?? '';
        teamDays.set(team, (teamDays.get(team) ?? 0) + row.units);
      }

      // Away today and the weeks: a public holiday is nobody's absence.
      const absences = ofPeople.filter((row) => row.requestId !== null && row.kind !== 'holiday');
      const awayToday = new Set(absences.filter((row) => row.state !== 'pending' && row.day === todayOf(setup, row.employeeId)).map((row) => row.employeeId)).size;
      const weeks: LeaveWeek[] = Array.from({ length: COMING_WEEKS }, (_, at) => {
        const start = core.addDays(firstWeek, at * 7);
        const end = core.addDays(start, 6);
        const inWeek = absences.filter((row) => row.day >= start && row.day <= end);
        const approved = new Set(inWeek.filter((row) => row.state !== 'pending').map((row) => row.employeeId));
        const waiting = new Set(inWeek.filter((row) => row.state === 'pending' && !approved.has(row.employeeId)).map((row) => row.employeeId));
        return { start, approved: approved.size, waiting: waiting.size };
      });
      const lastMonth = year < core.yearOf(today) ? 12 : year > core.yearOf(today) ? 0 : Number(today.slice(5, 7));
      const monthList = Array.from({ length: lastMonth }, (_, at) => {
        const month = `${String(year)}-${String(at + 1).padStart(2, '0')}-01`;
        return { month, days: days(months.get(month) ?? 0) };
      });

      // The teams, by the people in them today.
      const departments = await labelsOf(target, target.view.table(rule.tables.positions), 'department_id');
      const teams = new Map<string, LeaveTeam & { days: number }>();
      for (const person of people) {
        const key = person.departmentId ?? '';
        const held = teams.get(key) ?? { key, label: key === '' ? '' : (departments.get(key) ?? key), people: 0, days: days(teamDays.get(key) ?? 0) };
        held.people += 1;
        teams.set(key, held);
      }

      // What waits, and who for: the one definition of who decides.
      const open: Row[] = [];
      for (let after: { at: string | null; id: string | null } = { at: null, id: null }; ; ) {
        const page = await kept.openRequests(target.table, after, PAGE);
        open.push(...page);
        if (page.length < PAGE) break;
        const last = page.at(-1)!;
        const at = last['asked_at'];
        after = { at: at === null || at === undefined ? null : new Date(at instanceof Date ? at : String(at)).toISOString(), id: String(last['id']) };
      }
      const marks = await kept.deciderMarks(open.map((row) => String(row['id'])));
      const byPeople = { setup, facts: peopleRowsFacts(door) };
      const needsYou: NeedsYouLine[] = [];
      let [waitingManager, waitingHr, waitingChange] = [0, 0, 0];
      for (const row of open) {
        const held = deciderRequestOf(byPeople, row, marks);
        if (held === null || !here.has(held.person.id)) continue;
        const answer = core.decidersOf(held.request, held.facts);
        if (!answer.decision) continue;
        const change = held.request.hasProposal === true;
        const atHr = AT_HR.has(answer.why);
        if (change) waitingChange += 1;
        else if (atHr) waitingHr += 1;
        else waitingManager += 1;
        if (atHr) needsYou.push({ kind: 'at-hr', request: String(row['id']), employee: held.person.id, name: held.person.name, days: days(Number(row['units'] ?? 0)), step: held.request.step ?? null, change, sample: isSample(held.person.id) });
      }

      // Limits more people ask for than it has places, still open to requests.
      for (const limit of setup.limits) {
        if (limit.last < today || (limit.closesOn !== null && limit.closesOn !== undefined && limit.closesOn < today)) continue;
        const inside = (await kept.liveBetween(limit.first, limit.last)).filter((row) => {
          const person = setup.people.get(row.employeeId);
          return person !== undefined && here.has(person.id) && row.requestId !== null && setup.types.get(row.typeId)?.limited === true && (limit.departmentId === null || person.departmentId === limit.departmentId);
        });
        const asking = new Set(inside.map((row) => row.employeeId)).size;
        if (asking > (limit.places ?? 0)) needsYou.push({ kind: 'contested', limit: limit.id, department: limit.departmentId === null ? null : { key: limit.departmentId, label: departments.get(limit.departmentId) ?? limit.departmentId }, first_day: limit.first, last_day: limit.last, places: limit.places ?? 0, asking, closes_on: limit.closesOn ?? null });
      }

      // The year close as it stands, worked out with nothing written.
      const closing = (await periods()?.closing(target, rule, year)) ?? null;
      const thisYear = year === core.yearOf(today) ? closing : ((await periods()?.closing(target, rule, core.yearOf(today))) ?? null);
      if (thisYear !== null && thisYear.noticesDue + thisYear.bounced > 0) needsYou.push({ kind: 'notices', due: thisYear.noticesDue, due_by: thisYear.noticesDueBy, bounced: thisYear.bounced });

      // Who starts, and whose last day comes, soon.
      const ahead = core.addDays(today, NEEDS_YOU_DAYS);
      for (const person of [...people].sort((a, b) => core.compareIds(a.id, b.id))) {
        if (person.started !== null && person.started > today && person.started <= ahead) needsYou.push({ kind: 'starts', employee: person.id, name: person.name, day: person.started, sample: isSample(person.id) });
        if (person.leftOn !== null && person.leftOn >= today && person.leftOn <= ahead) needsYou.push({ kind: 'last-day', employee: person.id, name: person.name, day: person.leftOn, sample: isSample(person.id) });
      }

      const joining = people.filter((one) => one.started !== null && one.started > today).length;
      const leaving = people.filter((one) => one.leftOn !== null).length;
      return {
        asOf: today,
        year,
        tiles: { people: people.length, active: people.length - joining - leaving, joining, leaving, awayToday, waiting: waitingManager + waitingHr + waitingChange, waitingManager, waitingHr, waitingChange, taken: days(taken), booked: days(booked), pending: days(pending) },
        weeks,
        months: monthList,
        teams: smallGroupsDropped([...teams.values()]),
        closing,
        needsYou,
      };
    },

    /**
     * The absence-by-team report over a period: annual leave alone, days
     * taken by the company's `today`, by each person's team (their position's
     * department) as it is today. A discreet type is never counted, whatever
     * its code. Everyone on the books on any day of the period is counted in
     * their team, so a group of fewer than five holds its figure back, and the
     * next smallest too when it alone is that small. Sample people are in it,
     * as they are in the Overview. Whether the reader may have it, and whether
     * it is switched on, is the caller's.
     */
    async absenceByTeam(target: WriteTarget, rule: TableLeaveRule, input: { today: string; from: string; to: string }): Promise<LeaveTeamReport> {
      const { today, from, to } = input;
      const { setup, kept } = await loadDoor(target.db, target, rule, '', deps);
      const people = [...setup.people.values()].filter((one) => (one.leftOn === null || one.leftOn >= from) && (one.started === null || one.started <= to));
      const here = new Set(people.map((one) => one.id));
      const annual = new Set([...setup.types.values()].filter((type) => type.code === 'annual' && !type.discreet).map((type) => type.id));
      const teamDays = new Map<string, number>();
      for (const row of await kept.liveBetween(from, to)) {
        if (!here.has(row.employeeId) || !annual.has(row.typeId)) continue;
        // The one rule: the morning of today has been taken, its afternoon is still ahead.
        if (core.dayStanding({ day: row.day, part: row.part === 'pm' ? 'pm' : 'am', state: row.state }, today) !== 'taken') continue;
        const team = setup.people.get(row.employeeId)?.departmentId ?? '';
        teamDays.set(team, (teamDays.get(team) ?? 0) + row.units);
      }
      const departments = await labelsOf(target, target.view.table(rule.tables.positions), 'department_id');
      const teams = new Map<string, LeaveTeam & { days: number }>();
      for (const person of people) {
        const key = person.departmentId ?? '';
        const held = teams.get(key) ?? { key, label: key === '' ? '' : (departments.get(key) ?? key), people: 0, days: days(teamDays.get(key) ?? 0) };
        held.people += 1;
        teams.set(key, held);
      }
      const split = smallGroupsDropped([...teams.values()]);
      return { asOf: today, from, to, teams: split.shown, withheld: split.withheld };
    },

    /**
     * What Get started checks before anyone signs in: who has no manager, no
     * work pattern, no place or no way to sign in; each place's confirmed
     * years; each policy group's rules. `address` is the column an invitation
     * goes to, when the app keeps one.
     */
    async setup(target: WriteTarget, rule: TableLeaveRule, input: { today: string; address: string | null; limitsOf?: ((preset: core.LeavePreset | null) => string[]) | undefined }): Promise<LeaveSetupFigures> {
      const { today } = input;
      const door = await loadDoor(target.db, target, rule, '', deps);
      const { setup } = door;
      const isSample = await door.samples();
      const people = [...setup.people.values()].filter((one) => onBooks(one, today)).sort((a, b) => core.compareIds(a.id, b.id));
      const peopleTable = target.view.table(rule.tables.people);
      const key = peopleTable.primaryKey[0];
      const addresses = new Map<string, string>();
      if (input.address !== null && key !== undefined && peopleTable.columns.has(input.address)) {
        const rows = (await target.db.selectFrom(peopleTable.id as never).select([key, input.address] as never).execute()) as Row[];
        for (const row of rows) {
          const value = row[input.address];
          if (typeof value === 'string' && value.trim() !== '') addresses.set(String(row[key]), value);
        }
      }
      const gap = (list: readonly LeavePerson[]): SetupGap => ({ count: list.length, people: list.slice(0, SETUP_NAMED).map((one) => ({ id: one.id, name: one.name })) });
      const hasPattern = (person: LeavePerson): boolean => (setup.terms.get(person.id) ?? []).some((term) => term.to === null || term.to >= today);
      const thisYear = core.yearOf(today);
      const locations = target.view.table(rule.tables.locations);
      const locationKey = locations.primaryKey[0];
      const label = labelColumnFor(target.view, locations);
      const names = new Map<string, string>();
      if (label !== null && locationKey !== undefined) {
        for (const row of (await target.db.selectFrom(locations.id as never).select([locationKey, label] as never).execute()) as Row[]) names.set(String(row[locationKey]), String(row[label] ?? ''));
      }
      const groups = (await target.db.selectFrom(target.view.table(rule.tables.groups).id as never).selectAll().execute()) as Row[];
      const word = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
      return {
        asOf: today,
        people: people.length,
        sample: people.filter((one) => isSample(one.id)).length,
        gaps: {
          noManager: gap(people.filter((one) => one.managerId === null)),
          noPattern: gap(people.filter((one) => !hasPattern(one))),
          noLocation: gap(people.filter((one) => one.locationId === null)),
          noSignIn: gap(people.filter((one) => one.userId === null && !addresses.has(one.id))),
        },
        places: [...setup.zones.entries()]
          .sort(([a], [b]) => core.compareIds(a, b))
          .map(([id, zone]) => ({ id, name: names.get(id) ?? id, zone, policyGroup: setup.groupOfLocation.get(id) ?? null, years: [thisYear, thisYear + 1].map((year) => ({ year, confirmed: setup.confirmed.get(id)?.has(year) === true })) })),
        policyGroups: groups
          .map((row) => {
            const id = String(row['id']);
            const preset = word(row['preset']);
            const limits = (input.limitsOf ?? ((one) => [...(one?.limits ?? [])]))(setup.presets.get(id) ?? null);
            return { id, preset, policies: (setup.policies.get(id) ?? []).length, defaultUnconfirmed: (preset === 'us' || core.statutoryFloorOf(preset) !== null) && (row['days_per_year'] === null || row['days_per_year'] === undefined), limits };
          })
          .sort((a, b) => core.compareIds(a.id, b.id)),
        patterns: setup.patternDays.size,
        types: setup.types.size,
        linked: people.filter((one) => one.userId !== null).length,
      };
    },
  };
}

export type LeaveFigures = ReturnType<typeof createLeaveFigures>;
