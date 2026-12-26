// SPDX-License-Identifier: MIT
/**
 * WHAT A DESK TELLS ITS STAFF BY ITSELF:
 *
 *  - ASSIGNED (`desk.assigned`): a ticket is somebody's now, given by a person
 *    (`staff.ts`), a rule or the team's next person (the intake). Its code,
 *    priority, team, inbox and when it came: never a word the customer wrote.
 *    A person who takes a ticket themself is not told.
 *  - AT RISK (`desk.at-risk`): a running target reached its last quarter
 *    (`deskCore.AT_RISK_SHARE`), told once a round: to the ticket's assignee;
 *    with none, to its team's leads where the desk marks leads (`lead` of its
 *    team members), else to its whole team. A ticket with neither tells nobody:
 *    it is in the open queue for whoever works it. The sweep runs every few
 *    minutes; the round told is kept as a `clock` line of the ticket's history.
 *  - THE WEEK (`desk.week`, the `desk-week` mail): on Monday, at the first
 *    hour of business on the desk's hours, the past Monday-to-Sunday's figures
 *    to everyone on a team: created, solved, targets met, the ratings when
 *    there are enough, and each team's own row when every team is big enough
 *    for its figures to describe no one (`deskCore.SMALL_TEAM`). The same mail
 *    for everyone, with no figure of any one person. An hour the server was
 *    down costs that desk one week's note. A person who turned the note's
 *    e-mail off in their notification settings is not sent it.
 *
 * Each in the person's own language, and the desk's time zone. Telling is
 * never what fails a verb: a notice that cannot be written is logged.
 */
import { deskCore } from '@adminium/manifest';
import { notificationPrefsRepo, usersRepo, type MetaDb } from '@adminium/meta';

import type { Row } from '../crud/mask.js';
import { instantOf } from '../crud/states.js';
import { enqueueEmail, type EmailLogger } from '../email/send.js';
import { postalAddressOf } from '../email/sender/marketing-settings.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { calendarOf, hoursOfTeam, readRounds, type DeskClockPlace } from './clocks.js';
import { deskFacts, deskTeams } from './figures.js';
import { deskDoorRows, flagOf, textOf, type DeskDoorPlace } from './door-rows.js';
import { deskDay, deskLongDay, deskWhen, intlTag } from './mail/words.js';
import type { DeskTarget } from './mail/rows.js';
import { byItself } from './own-hand.js';
import type { DeskAssignedNotice } from './staff.js';
import type { DeskTicketChange } from './intake.js';

export const DESK_ASSIGNED_NOTICE = 'desk.assigned';
export const DESK_AT_RISK_NOTICE = 'desk.at-risk';
export const DESK_WEEK_NOTICE = 'desk.week';
export const DESK_WEEK_TEMPLATE_KEY = 'desk-week';

/** The at-risk sweep, every five minutes; the week's note, once an hour. */
export const DESK_AT_RISK_JOB = 'desk.at-risk';
export const DESK_AT_RISK_CRON = '*/5 * * * *';
export const DESK_WEEK_JOB = 'desk.week';
export const DESK_WEEK_CRON = '7 * * * *';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Tickets read a page at a time. */
const PAGE = 200;

export interface DeskNoticesDeps {
  meta: MetaDb;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
}

export interface DeskNotices {
  /** A person told a ticket is theirs (the staff's verbs). */
  assigned: DeskAssignedNotice;
  /** The same for a ticket the intake gave somebody: a new one routed, or one handed on. */
  heard(change: DeskTicketChange): Promise<void>;
  /** The at-risk sweep of one desk: how many were told. */
  atRisk(target: DeskTarget & { key: string }, at: number): Promise<number>;
  /** The week's note of one desk, when its hour is now: how many were sent it. */
  week(target: DeskTarget & { key: string }, at: number): Promise<number>;
}

const placeOf = (target: DeskTarget): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db: target.db, dialect: target.dialect });
const clockPlaceOf = (target: DeskTarget): DeskClockPlace => ({ view: target.view, rule: target.rule, db: target.db, dialect: target.dialect });

/** The user an agents row signs in as, while that agent is active. */
async function agentUser(target: DeskTarget, agentId: string): Promise<string | null> {
  const row = await deskDoorRows(placeOf(target)).byId('agents', agentId);
  if (row === null || (row['active'] !== undefined && row['active'] !== null && !flagOf(row['active']))) return null;
  return textOf(row['user_id']);
}

/** The users of a team's active people: its leads alone when asked and the desk marks any. */
async function teamUsers(target: DeskTarget, teamId: string, leadsOnly: boolean): Promise<string[]> {
  const rows = deskDoorRows(placeOf(target));
  const members = await rows.where('teamMembers', { team_id: teamId }, 500);
  const leads = rows.has('teamMembers', 'lead') ? members.filter((member) => flagOf(member['lead'])) : [];
  const chosen = leadsOnly && leads.length > 0 ? leads : members;
  const users = new Set<string>();
  for (const member of chosen) {
    const user = await agentUser(target, String(member['agent_id']));
    if (user !== null) users.add(user);
  }
  return [...users];
}

/** Minutes as a span of time in a language ("1 hr, 20 min"). */
function durationOf(tag: string, minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  const days = Math.floor(whole / 1440);
  const hours = Math.floor((whole % 1440) / 60);
  const mins = whole % 60;
  const unit = (value: number, name: 'day' | 'hour' | 'minute') => new Intl.NumberFormat(tag, { style: 'unit', unit: name, unitDisplay: 'short' }).format(value);
  const parts = [days > 0 ? unit(days, 'day') : null, hours > 0 ? unit(hours, 'hour') : null, mins > 0 || whole === 0 ? unit(mins, 'minute') : null].filter((part): part is string => part !== null);
  return new Intl.ListFormat(tag, { style: 'narrow', type: 'unit' }).format(parts);
}

export function createDeskNotices(deps: DeskNoticesDeps): DeskNotices {
  const tell = async (userId: string, kind: string, title: string, body: string, target: DeskTarget, ticket: Row, at: number): Promise<void> => {
    const pk = target.tickets.primaryKey[0] ?? 'id';
    const code = textOf(ticket['code']) ?? String(ticket['id']);
    await notify(
      deps.meta,
      { userId, kind, title, body, entity: { connectionId: target.connectionId, table: target.tickets.id, pk: { [pk]: ticket['id'] as string | number }, label: code } },
      { at, ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) },
    );
  };

  /** The desk's zone for a ticket: its team's hours', else the desk's first. */
  const zoneOf = async (target: DeskTarget, team: string | null): Promise<string> => (await calendarOf(clockPlaceOf(target), await hoursOfTeam(clockPlaceOf(target), team))).input.zone;

  async function assigned(input: Parameters<DeskAssignedNotice>[0]): Promise<void> {
    const { target, ticketId, agentId, byUserId, at } = input;
    const userId = await agentUser(target, agentId);
    if (userId === null || userId === byUserId) return;
    const rows = deskDoorRows(placeOf(target));
    const ticket = await rows.byId('tickets', ticketId);
    if (ticket === null) return;
    const { t, language } = await translatorFor(deps.meta, userId);
    const locale = language ?? 'en-US';
    const code = textOf(ticket['code']) ?? ticketId;
    const teamId = textOf(ticket['team_id']);
    const team = teamId === null ? null : textOf((await rows.byId('teams', teamId))?.['name']);
    const inboxId = textOf(ticket['inbox_id']);
    const inbox = inboxId === null ? null : textOf((await rows.byId('inboxes', inboxId))?.['name']);
    const zone = await zoneOf(target, teamId);
    const priority = priorityWord(t, textOf(ticket['priority']));
    const created = instantOf(ticket['created_at']);
    const title = t('email:deskNotices.assigned.title', { code, defaultValue: '{code} is assigned to you' });
    const lines = [
      t('email:deskNotices.line.priority', { value: priority, defaultValue: 'Priority: {value}' }),
      team === null ? null : t('email:deskNotices.line.team', { value: team, defaultValue: 'Team: {value}' }),
      inbox === null ? null : t('email:deskNotices.line.inbox', { value: inbox, defaultValue: 'Inbox: {value}' }),
      created === null ? null : t('email:deskNotices.line.created', { value: deskWhen(locale, created, zone), defaultValue: 'Created: {value}' }),
    ].filter((line): line is string => line !== null);
    const body = `${lines.join('\n')}\n\n${t('email:deskNotices.noWords', { defaultValue: 'This doesn’t include what the customer wrote. Open the ticket to read it.' })}`;
    await tell(userId, DESK_ASSIGNED_NOTICE, title, body, target, ticket, at);
  }

  async function assignedSafely(input: Parameters<DeskAssignedNotice>[0]): Promise<void> {
    try {
      await assigned(input);
    } catch (error) {
      deps.logger?.warn({ err: error, ticket: input.ticketId }, 'desk: an assignee could not be told');
    }
  }

  return {
    assigned,

    async heard({ target, before, after }) {
      const agentId = textOf(after['assignee_id']);
      if (agentId === null || agentId === textOf(before?.['assignee_id'])) return;
      await assignedSafely({ target: target as DeskTarget & { key: string }, ticketId: String(after['id']), agentId, byUserId: null, at: Date.now() });
    },

    async atRisk(target, at) {
      const rows = deskDoorRows(placeOf(target));
      const { db } = target;
      const ref = (column: string) => db.dynamic.ref(column);
      const now = rows.instant('tickets', 'sla_risk_at', at);
      let told = 0;
      let afterId: unknown = null;
      for (;;) {
        let query = db
          .selectFrom(target.tickets.id as never)
          .selectAll()
          .where(ref('sla_risk_at'), '<=', now as never)
          .where((eb) => eb.or([eb(ref('sla_miss_at'), 'is', null), eb(ref('sla_miss_at'), '>', now as never)]))
          .where(ref('state'), 'not in', ['solved', 'closed'] as never)
          .where(ref('merged_into'), 'is', null);
        if (afterId !== null) query = query.where(ref('id'), '>', afterId as never);
        const page = (await query.orderBy(ref('id')).limit(PAGE).execute()) as Row[];
        if (page.length === 0) break;
        afterId = page[page.length - 1]!['id'];
        for (const ticket of page) {
          try {
            told += await riskOf(target, ticket, at);
          } catch (error) {
            deps.logger?.warn({ err: error, ticket: ticket['id'] }, 'desk: a target at risk could not be told');
          }
        }
      }
      return told;
    },

    async week(target, at) {
      return weekOf(target, at);
    },
  };

  /** One ticket's rounds at risk now, each told once. */
  async function riskOf(target: DeskTarget, ticket: Row, at: number): Promise<number> {
    const rows = deskDoorRows(placeOf(target));
    const ticketId = String(ticket['id']);
    const teamId = textOf(ticket['team_id']);
    const { calendar, input } = await calendarOf(clockPlaceOf(target), await hoursOfTeam(clockPlaceOf(target), teamId));
    const toldBefore = new Set(
      (await rows.where('events', { ticket_id: ticketId, kind: 'clock' }, 500))
        .map((event) => readData(event['data']))
        .filter((data) => data['told'] === 'at-risk')
        .map((data) => `${String(data['name'])}:${String(data['round'])}`),
    );
    let told = 0;
    for (const round of await readRounds(clockPlaceOf(target), ticketId)) {
      if (round.state.stoppedAt !== null || round.state.runningSince === null) continue;
      const reading = deskCore.readRound(calendar, round.state, at);
      if (reading.band !== 'at_risk' || toldBefore.has(`${round.name}:${round.round}`)) continue;
      // Kept first: a sweep that stops half-way never tells a round twice.
      await byItself(deps.meta, placeOf(target), ticketId, async (db) => {
        const own = deskDoorRows({ ...placeOf(target), db });
        await own.insert('events', { ticket_id: ticketId, kind: 'clock', data: { told: 'at-risk', name: round.name, round: round.round }, at: own.instant('events', 'at', at) });
      });
      const assignee = textOf(ticket['assignee_id']);
      const users = assignee !== null ? [await agentUser(target, assignee)].filter((user): user is string => user !== null) : teamId !== null ? await teamUsers(target, teamId, true) : [];
      for (const userId of users) {
        const { t, language } = await translatorFor(deps.meta, userId);
        const locale = language ?? 'en-US';
        const tag = intlTag(locale);
        const code = textOf(ticket['code']) ?? ticketId;
        const clock = clockWord(t, round.name);
        const due = reading.dueAt;
        const when = due === null ? '' : deskWhen(locale, due, input.zone);
        const title =
          due === null
            ? t('email:deskNotices.atRisk.titleNoDue', { code, clock, defaultValue: 'Target at risk: {code}, {clock}' })
            : t('email:deskNotices.atRisk.title', { code, clock, when, defaultValue: 'Target at risk: {code}, {clock} due {when}' });
        const reason = t('email:deskNotices.atRisk.reason', { left: durationOf(tag, reading.left), target: durationOf(tag, round.state.target), defaultValue: '{left} left of a {target} target.' });
        const lines = [
          reason,
          t('email:deskNotices.line.priority', { value: priorityWord(t, textOf(ticket['priority'])), defaultValue: 'Priority: {value}' }),
          due === null ? null : t('email:deskNotices.line.due', { value: when, defaultValue: 'Due: {value}' }),
        ].filter((line): line is string => line !== null);
        const body = `${lines.join('\n')}\n\n${t('email:deskNotices.atRisk.why', { share: `${String(deskCore.AT_RISK_SHARE)}%`, defaultValue: 'We send this when {share} of a target is left. Targets count the desk’s working hours only.' })}`;
        await tell(userId, DESK_AT_RISK_NOTICE, title, body, target, ticket, at);
        told += 1;
      }
    }
    return told;
  }

  /**
   * The week's note, when this hour holds the desk's Monday start of business
   * (its first span of the week, on its first hours; Monday 09:00 with none).
   */
  async function weekOf(target: DeskTarget & { key: string }, at: number): Promise<number> {
    const { input } = await calendarOf(clockPlaceOf(target), await hoursOfTeam(clockPlaceOf(target), null));
    const zone = input.zone;
    const start = weekStartOf(input, at);
    if (!(start <= at && at < start + HOUR)) return 0;
    const monday = deskCore.dayNumberAt(start, zone);
    const midnight = (day: number) => {
      const date = deskCore.dateOfDayNumber(day);
      return deskCore.instantOfWall({ ...date, hour: 0, minute: 0 }, zone);
    };
    const window = { from: midnight(monday - 7), to: midnight(monday) };

    const rows = deskDoorRows(placeOf(target));
    const factsPlace = { db: target.db, dialect: target.dialect, table: target.tickets, rule: target.rule, rowTest: null };
    const facts = await deskFacts(factsPlace, window);
    const part = deskCore.reportPart(facts, window);
    const { teams } = await deskTeams(factsPlace);
    const byTeam = deskCore.byTeam(facts, teams, window);
    const teamRows = teams.length > 1 && byTeam.length === teams.length ? byTeam : [];

    // Everyone on a team, once.
    const users = new Set<string>();
    for (const team of teams) for (const user of await teamUsers(target, team.id, false)) users.add(user);
    if (users.size === 0) return 0;

    const [settings] = await rows.where('settings', {}, 1);
    const business = textOf(settings?.['business_name']) ?? '';
    const postal = (await postalAddressOf(deps.meta)) ?? business;
    const lastDay = window.to - DAY / 2;
    let sent = 0;
    for (const userId of users) {
      try {
        if (!(await notificationPrefsRepo(deps.meta).channelsFor(userId, DESK_WEEK_NOTICE)).email) continue;
        const user = await usersRepo(deps.meta).findById(userId);
        if (user === null || user.status === 'suspended' || user.status === 'sample') continue;
        const { t, language } = await translatorFor(deps.meta, userId);
        const locale = language ?? 'en-US';
        const tag = intlTag(locale);
        const number = (value: number) => new Intl.NumberFormat(tag).format(value);
        const met = part.targetsMet;
        const metLine =
          met.of === 0
            ? t('email:deskNotices.week.noTargets', { defaultValue: 'No target clock stopped this week.' })
            : t('email:deskNotices.week.metLine', { met: number(met.met), of: number(met.of), pct: `${number(met.pct ?? 0)}%`, defaultValue: '{met} of {of} targets met, {pct}.' });
        const ratings =
          part.rating.answers === 0
            ? ''
            : part.rating.shown
              ? t('email:deskNotices.week.ratings', { answers: number(part.rating.answers), pct: `${number(part.rating.pct ?? 0)}%`, defaultValue: 'Ratings: {answers} answers this week, {pct} said we helped.' })
              : t('email:deskNotices.week.ratingsFew', { answers: number(part.rating.answers), floor: number(deskCore.RATING_FLOOR), defaultValue: 'Ratings: {answers} answers this week. A share is shown from {floor} answers.' });
        const teamsText = teamRows
          .map((team) => t('email:deskNotices.week.team', { name: team.name, created: number(team.created), solved: number(team.solved), met: number(team.targetsMet.met), of: number(team.targetsMet.of), defaultValue: '{name}: {created} created, {solved} solved, {met} of {of} targets met' }))
          .join('\n');
        const queued = await enqueueEmail(
          { meta: deps.meta, ...(deps.logger === undefined ? {} : { logger: deps.logger }) },
          {
            to: user.email,
            templateKey: DESK_WEEK_TEMPLATE_KEY,
            locale: locale.replace('-', '_'),
            vars: {
              business,
              postal,
              from: deskDay(locale, window.from, zone),
              to: deskDay(locale, lastDay, zone),
              fromLong: deskLongDay(locale, window.from, zone),
              toLong: deskLongDay(locale, lastDay, zone),
              created: number(part.created),
              solved: number(part.solved),
              met: number(met.met),
              metLine,
              teams: teamsText,
              ratings,
            },
            autoSubmitted: true,
            dedupeKey: `desk-week:${target.connectionId}:${target.tickets.id}:${userId}:${String(window.to)}`,
          },
        );
        if (queued !== null) sent += 1;
      } catch (error) {
        deps.logger?.warn({ err: error, userId }, 'desk: the week’s note could not be sent to a person');
      }
    }
    return sent;
  }
}

/** A row's `data`, as an object whatever the engine kept it as. */
function readData(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed !== null && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

type T = (key: string, options: Record<string, unknown>) => string;

function priorityWord(t: T, priority: string | null): string {
  if (priority === 'low') return t('email:deskNotices.priority.low', { defaultValue: 'Low' });
  if (priority === 'high') return t('email:deskNotices.priority.high', { defaultValue: 'High' });
  if (priority === 'urgent') return t('email:deskNotices.priority.urgent', { defaultValue: 'Urgent' });
  return t('email:deskNotices.priority.normal', { defaultValue: 'Normal' });
}

function clockWord(t: T, name: string): string {
  if (name === 'first') return t('email:deskNotices.clock.first', { defaultValue: 'first reply' });
  if (name === 'next') return t('email:deskNotices.clock.next', { defaultValue: 'next reply' });
  return t('email:deskNotices.clock.resolution', { defaultValue: 'resolution' });
}

/**
 * The start of business of the week `at` is in, in the desk's zone: the first
 * span of the first weekday that has one, on that week's day; Monday 09:00
 * for a desk with no hours.
 */
export function weekStartOf(input: deskCore.WorkingCalendarInput, at: number): number {
  const zone = input.zone;
  const today = deskCore.dayNumberAt(at, zone);
  // Day 0 (1970-01-01) was a Thursday: Monday is 3 days on.
  const monday = today - ((today - 4 + 7 * 1000) % 7);
  const index = deskCore.DESK_WEEKDAYS.findIndex((day) => (input.week[day] ?? []).length > 0);
  const first = index < 0 ? null : [...(input.week[deskCore.DESK_WEEKDAYS[index]!] ?? [])].sort((a, b) => a[0].localeCompare(b[0]))[0]![0];
  const [hour, minute] = (first ?? '09:00').split(':').map(Number);
  const date = deskCore.dateOfDayNumber(monday + Math.max(0, index));
  return deskCore.instantOfWall({ ...date, hour: hour ?? 9, minute: minute ?? 0 }, zone);
}
