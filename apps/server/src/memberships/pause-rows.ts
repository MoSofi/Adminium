// SPDX-License-Identifier: MIT
/**
 * The pauses members made, as they are kept: closing one, what they add to
 * the minimum term, and the one a membership did not come back from. Apart
 * from what a member and the hourly run do with them (`pauses.ts`), so the
 * resume staff make and the settle can read them.
 */
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, type Membership, type MembershipPause, type MetaDb } from '@adminium/meta';

import { mirrorPause, type MirrorDeps } from './mirror.js';

/** What the pauses of a membership add to its minimum term: the days each is to run, or ran. */
export function termMovedBy(pauses: readonly Pick<MembershipPause, 'movesTerm' | 'state' | 'fromAt' | 'untilAt' | 'endedAt'>[]): number {
  let sum = 0;
  for (const one of pauses) {
    if (!one.movesTerm || one.state === 'dropped' || one.state === 'unpaid') continue;
    const end = one.state === 'over' && one.endedAt !== null ? Math.min(one.endedAt, one.untilAt) : one.untilAt;
    sum += Math.max(0, end - one.fromAt);
  }
  return sum;
}

/** Closes a pause here and in the app. False when another run closed it first. */
export async function closePause(deps: MirrorDeps, entry: MembershipEntry, pause: MembershipPause, state: 'over' | 'dropped', at: number): Promise<boolean> {
  const closed = await membershipsRepo(deps.meta).movePause(pause.id, ['unpaid', 'booked', 'running'], { state, nextTryAt: null }, at);
  if (closed) await mirrorPause(deps, entry, pause, state);
  return closed;
}

/**
 * The member's pause of a membership that runs again, or will not: closed,
 * and the minimum term worked out from what was really paused. Called by the
 * resume itself, whoever asked for it. Answers the pause closed.
 */
export async function pauseLeft(deps: MirrorDeps, entry: MembershipEntry, membership: Membership, at: number): Promise<MembershipPause | null> {
  const repo = membershipsRepo(deps.meta);
  const open = (await repo.pausesOf(membership.id)).find((one) => one.state === 'booked' || one.state === 'running');
  if (open === undefined) return null;
  if (!(await closePause(deps, entry, open, open.fromAt < at ? 'over' : 'dropped', at))) return null;
  const moved = termMovedBy(await repo.pausesOf(membership.id));
  for (let tries = 0, current = await repo.get(membership.id); tries < 5 && current !== null && current.status !== 'ended' && current.termMovedBy !== moved; tries += 1) {
    if ((await repo.move(current.id, current.version, { termMovedBy: moved }, at)) !== null) break;
    current = await repo.get(membership.id);
  }
  return open;
}

/** The pause of a membership that did not come back on its day, or null: what tells its `past_due` from a failed renewal. */
export async function declinedResume(meta: MetaDb, membership: Pick<Membership, 'id' | 'status' | 'pauseFrom'>): Promise<MembershipPause | null> {
  if (membership.pauseFrom !== null || (membership.status !== 'past_due' && membership.status !== 'lapsed')) return null;
  return (await membershipsRepo(meta).pausesOf(membership.id)).find((one) => one.state === 'over' && one.tries > 0) ?? null;
}
