// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHERE A NEW TICKET GOES, read from the desk's own rows: its routing rules
 * (`deskCore.routeTicket`) and, when they ask for it, the team's next person
 * (`deskCore.pickNextPerson`).
 *
 * The rules are read before the ticket's transaction: they name the team, and
 * the team's name is what the pick holds (`teamLock`), taken before the
 * transaction as every named lock is. The pick itself counts open tickets
 * inside the transaction, holding that name, so two tickets opened at once
 * are given to two people rather than both to the one who had fewest.
 */
import { DESK_OPEN_STATES, deskCore } from '@adminium/manifest';
import { usersRepo, type MetaDb } from '@adminium/meta';

import type { NamedLock } from '../crud/capacity/locks.js';
import type { Row } from '../crud/mask.js';
import { instantOf } from '../crud/states.js';
import { deskDoorRows, flagOf, textOf, wholeOf, type DeskDoorPlace } from './door-rows.js';

/** A team's next person is picked holding its name, so two tickets at once go to two people. */
export const teamLock = (connectionId: string, teamId: string): NamedLock => ({ name: `desk|${connectionId}|team|${teamId}`, busy: 'WRITE_CONFLICT' });

/** The rules of a desk, as rows, active or not (`routeTicket` runs only the active). */
export async function routingRules(place: DeskDoorPlace): Promise<Row[]> {
  return deskDoorRows(place).where('rules', {}, 200);
}

/** Where the rules send a ticket opened with these facts. */
export async function routeOf(place: DeskDoorPlace, facts: deskCore.DeskRouteFacts): Promise<deskCore.DeskRouted> {
  return deskCore.routeTicket(await routingRules(place), facts);
}

/**
 * The team's next person, counted now: of its people who are active at the
 * desk and whose account is here (not suspended or gone), the one with the
 * fewest open tickets, then the one whose last came longest ago, then the
 * team's order. Null when the team has nobody to give it to.
 */
export async function nextPersonOf(place: DeskDoorPlace, meta: MetaDb, teamId: string): Promise<string | null> {
  const rows = deskDoorRows(place);
  const members = await rows.where('teamMembers', { team_id: teamId }, 500);
  if (members.length === 0) return null;
  const candidates: deskCore.DeskPickCandidate[] = [];
  const users = usersRepo(meta);
  for (const [order, member] of members.entries()) {
    const agentId = textOf(member['agent_id']);
    if (agentId === null) continue;
    const agent = await rows.byId('agents', agentId);
    if (agent === null || !flagOf(agent['active'] ?? true)) continue;
    const userId = textOf(agent['user_id']);
    // An agent with no account, or one who has left, is given nothing.
    if (userId === null) continue;
    const user = await users.findById(userId);
    if (user === null || user.status !== 'active') continue;
    const { open, last } = await workOf(place, agentId);
    candidates.push({ agent: agentId, open, lastAssignedAt: last, order });
  }
  return deskCore.pickNextPerson(candidates);
}

/** How many tickets a person is working now, and when their newest was given to them. */
async function workOf(place: DeskDoorPlace, agentId: string): Promise<{ open: number; last: number | null }> {
  const { db } = place;
  const tickets = place.tickets;
  const ref = (column: string) => db.dynamic.ref(column);
  const key = tickets.columns.get('assignee_id');
  const id = key !== undefined && ['integer', 'bigint'].includes(key.logicalType) ? Number(agentId) : agentId;
  const counted = (await db
    .selectFrom(tickets.id as never)
    .select((eb) => eb.fn.countAll().as('n'))
    .where(ref('assignee_id'), '=', id as never)
    .where(ref('state'), 'in', [...DESK_OPEN_STATES] as never)
    .where(ref('merged_into'), 'is', null)
    .where(ref('spam_at'), 'is', null)
    .executeTakeFirst()) as Row | undefined;
  // The newest ticket of theirs, open or not, says how long they have waited: one handed on since counts for whoever has it now.
  const ever = (await db
    .selectFrom(tickets.id as never)
    .select((eb) => eb.fn.max(ref('assigned_at') as never).as('last'))
    .where(ref('assignee_id'), '=', id as never)
    .executeTakeFirst()) as Row | undefined;
  return { open: wholeOf(counted?.['n'], 0), last: instantOf(ever?.['last']) };
}
