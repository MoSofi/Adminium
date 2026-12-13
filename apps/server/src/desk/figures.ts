// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S FIGURES, READ ONCE. Reports and the Support Overview's cards are
 * worked out by the same pure functions (`deskCore.reportPart` and its
 * neighbours) over the same rows, read here: the tickets made in a period,
 * the rounds of their clocks that stopped in it, and the answers customers
 * gave. A reader held to some tickets is given the figures of those alone;
 * the cards ask whether they reach every ticket first, and refuse otherwise.
 *
 * A merged ticket, and a guest's ticket still waiting for its sender to
 * confirm their address, are in no figure.
 */
import { deskCore } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { TableDeskRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { RowTest } from '../crud/row-limit.js';
import { instantOf } from '../crud/states.js';
import { bindWriteValue } from '../crud/write-values.js';
import type { Dialect } from '@adminium/engine';
import { DESK_DONE_STATES } from './queue.js';

type Window = deskCore.DeskWindow;

/** The rows a period's figures are worked out from. */
export interface DeskFacts {
  tickets: deskCore.DeskReportTicket[];
  rounds: deskCore.DeskReportRound[];
  ratings: deskCore.DeskReportRating[];
}

export interface DeskFactsPlace {
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  /** The ticket table. */
  table: ResolvedTable;
  rule: TableDeskRule;
  /** The reader's row test on the ticket table; null when they reach every ticket. */
  rowTest: RowTest | null;
}

const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const whole = (value: unknown): number => {
  const number = typeof value === 'bigint' ? Number(value) : Number(value ?? 0);
  return Number.isFinite(number) ? Math.trunc(number) : 0;
};
/** Ids asked about at once, well under every engine's limit on bound values. */
const CHUNK = 500;

function boundAt(place: DeskFactsPlace, table: ResolvedTable, column: string, at: number): unknown {
  const resolved = table.columns.get(column);
  const iso = new Date(at).toISOString();
  return resolved === undefined ? iso : bindWriteValue(resolved, iso, place.dialect);
}

/** The tickets among `ids` that count: the reader reaches them, and they are neither merged nor waiting to be confirmed. */
async function countedTickets(place: DeskFactsPlace, ids: readonly string[]): Promise<Row[]> {
  const out: Row[] = [];
  const reach = place.rowTest === null ? null : (await place.rowTest.prepare?.(place.db as never), place.rowTest(place.db as never, 't'));
  for (let start = 0; start < ids.length; start += CHUNK) {
    let query = place.db
      .selectFrom(`${place.table.id} as t` as never)
      .select(['t.id', 't.team_id', 't.topic_id', 't.created_at'] as never)
      .where('t.id' as never, 'in', ids.slice(start, start + CHUNK) as never)
      .where(sql`t.merged_into is null and t.spam_at is null and t.unconfirmed_until is null` as never);
    if (reach !== null) query = query.where(reach as never);
    out.push(...((await query.execute()) as Row[]));
  }
  return out;
}

/**
 * The rows of a period: tickets made in it, rounds stopped in it, answers
 * given in it, each of a ticket that counts for this reader. A round's
 * ticket may have been made before the period: it is read too, for its team.
 */
export async function deskFacts(place: DeskFactsPlace, window: Window): Promise<DeskFacts> {
  const { db, rule, table } = place;
  // Every time column of a desk is an instant, bound as the ticket's own is.
  const from = boundAt(place, table, 'created_at', window.from);
  const to = boundAt(place, table, 'created_at', window.to);
  const made = ((await db
    .selectFrom(`${table.id} as t` as never)
    .select('t.id' as never)
    .where('t.created_at' as never, '>', from as never)
    .where('t.created_at' as never, '<=', to as never)
    .execute()) as Row[]).map((row) => String(row['id']));
  const stopped = (await db
    .selectFrom(rule.tables.clocks as never)
    .select(['ticket_id', 'team_id', 'name', 'basis', 'target_min', 'used_min', 'stopped_at', 'outcome'] as never)
    .where('stopped_at' as never, '>', from as never)
    .where('stopped_at' as never, '<=', to as never)
    .execute()) as Row[];
  const answered = (await db
    .selectFrom(rule.tables.ratings as never)
    .select(['ticket_id', 'score', 'answered_at'] as never)
    .where('answered_at' as never, '>', from as never)
    .where('answered_at' as never, '<=', to as never)
    .execute()) as Row[];

  const ids = [...new Set([...made, ...stopped.map((row) => String(row['ticket_id'])), ...answered.map((row) => String(row['ticket_id']))])];
  const counted = await countedTickets(place, ids);
  const kept = new Set(counted.map((row) => String(row['id'])));
  const tickets = counted
    .map((row): deskCore.DeskReportTicket | null => {
      const createdAt = instantOf(row['created_at']);
      return createdAt === null ? null : { id: String(row['id']), team: text(row['team_id']), topic: text(row['topic_id']), createdAt };
    })
    .filter((ticket): ticket is deskCore.DeskReportTicket => ticket !== null);
  const rounds = stopped
    .filter((row) => kept.has(String(row['ticket_id'])))
    .map((row): deskCore.DeskReportRound | null => {
      const name = row['name'];
      const outcome = row['outcome'];
      if (name !== 'first' && name !== 'next' && name !== 'resolution') return null;
      if (outcome !== 'met' && outcome !== 'missed' && outcome !== 'void') return null;
      return {
        ticket: String(row['ticket_id']),
        team: text(row['team_id']),
        name,
        basis: row['basis'] === 'calendar' ? 'calendar' : 'business',
        target: whole(row['target_min']),
        used: whole(row['used_min']),
        stoppedAt: instantOf(row['stopped_at']),
        outcome,
      };
    })
    .filter((round): round is deskCore.DeskReportRound => round !== null);
  const ratings = answered
    .filter((row) => kept.has(String(row['ticket_id'])))
    .map((row): deskCore.DeskReportRating | null => {
      const at = instantOf(row['answered_at']);
      const score = row['score'];
      return at === null || (score !== 'good' && score !== 'bad') ? null : { ticket: String(row['ticket_id']), score, at };
    })
    .filter((rating): rating is deskCore.DeskReportRating => rating !== null);
  return { tickets, rounds, ratings };
}

/** Whether this reader reaches every ticket of the desk: a lead who holds every team does, as the admin does. */
export async function reachesEveryTicket(place: DeskFactsPlace): Promise<boolean> {
  if (place.rowTest === null) return true;
  const count = async (limited: boolean): Promise<number> => {
    let query = place.db.selectFrom(`${place.table.id} as t` as never).select(sql`count(*)`.as('n') as never);
    if (limited) {
      await place.rowTest!.prepare?.(place.db as never);
      query = query.where(place.rowTest!(place.db as never, 't') as never);
    }
    return whole(((await query.execute()) as Row[])[0]?.['n']);
  };
  return (await count(true)) === (await count(false));
}

/** The desk's teams with how many active people each has, and how many active people the desk has. */
export async function deskTeams(place: Pick<DeskFactsPlace, 'db' | 'rule'>): Promise<{ teams: deskCore.DeskReportTeam[]; activePeople: number; agentNames: Map<string, string> }> {
  const { db, rule } = place;
  const agents = (await db.selectFrom(rule.tables.agents as never).select(['id', 'name', 'active'] as never).execute()) as Row[];
  const on = (value: unknown) => value === true || value === 1 || value === '1' || value === 't' || value === 'true' || value === 1n;
  const active = new Set(agents.filter((row) => on(row['active'])).map((row) => String(row['id'])));
  const members = (await db.selectFrom(rule.tables.teamMembers as never).select(['team_id', 'agent_id'] as never).execute()) as Row[];
  const teams = (await db.selectFrom(rule.tables.teams as never).selectAll().execute()) as Row[];
  const people = (team: string) => new Set(members.filter((row) => String(row['team_id']) === team && active.has(String(row['agent_id']))).map((row) => String(row['agent_id']))).size;
  return {
    teams: teams
      .map((row) => ({ id: String(row['id']), name: text(row['name']) ?? String(row['id']), active: people(String(row['id'])) }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    activePeople: active.size,
    agentNames: new Map(agents.map((row) => [String(row['id']), text(row['name']) ?? String(row['id'])])),
  };
}

/** The desk's topics by key, with the name a person reads where the table has one. */
export async function deskTopicNames(place: Pick<DeskFactsPlace, 'db' | 'rule'>): Promise<Map<string, string>> {
  const rows = (await place.db.selectFrom(place.rule.tables.topics as never).selectAll().execute()) as Row[];
  return new Map(rows.map((row) => [String(row['id']), text(row['name']) ?? text(row['label']) ?? String(row['id'])]));
}

/** Open tickets this reader reaches, by who works them, in name order: for a desk whose per-person switch is on. */
export async function openByPerson(place: DeskFactsPlace, names: ReadonlyMap<string, string>): Promise<{ agent: string; name: string; open: number }[]> {
  let query = place.db
    .selectFrom(`${place.table.id} as t` as never)
    .select(['t.assignee_id', sql`count(*)`.as('n')] as never)
    .where(sql`t.merged_into is null and t.spam_at is null and t.unconfirmed_until is null and t.assignee_id is not null and (t.state is null or t.state not in (${sql.join([...DESK_DONE_STATES])}))` as never)
    .groupBy('t.assignee_id' as never);
  if (place.rowTest !== null) {
    await place.rowTest.prepare?.(place.db as never);
    query = query.where(place.rowTest(place.db as never, 't') as never);
  }
  const rows = (await query.execute()) as Row[];
  return rows
    .map((row) => ({ agent: String(row['assignee_id']), name: names.get(String(row['assignee_id'])) ?? String(row['assignee_id']), open: whole(row['n']) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.agent.localeCompare(b.agent));
}
