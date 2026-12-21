// SPDX-License-Identifier: MIT
/**
 * A MEMBERSHIP STOPS GIVING WHAT IT GIVES: told once, for whatever was built
 * on it (classes booked past that moment).
 *
 *   - `ended`: it ended, by its own end, by staff, by its service or by a
 *     withdrawal (`withdrawn`). From the moment it ended.
 *   - `pause`: a pause is booked. From the day it begins, to the day it ends
 *     where that is known.
 *
 * A failed charge (`past_due`, `lapsed`) is none of these: the money may still
 * come, and what was booked stands. Nor is a cancel at the end of a period: it
 * is told when it ends.
 *
 * Whoever wants to hear registers with `on` before the server starts. The
 * telling is a job, so it outlives a restart; it is marked told in meta, once
 * for each such moment of a membership, and the hourly run tells what a stopped
 * server never did. A listener may still hear a moment twice, and must bear it.
 */
import { membershipsRepo, type Membership, type MembershipNoticeKind, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';

export const MEMBERSHIPS_CHANGED_JOB = 'memberships.changed';

const changeSchema = z
  .object({
    membershipId: z.string().min(1).max(64),
    connectionId: z.string().min(1).max(64),
    appKey: z.string().min(1).max(128),
    /** The app's member table, and the row of the membership in it (null when it was never made). */
    membersTable: z.string().min(1).max(255),
    memberKey: z.string().max(255).nullable(),
    /** The row of the person it is for. */
    personKey: z.string().max(255),
    mode: z.enum(['test', 'live']),
    what: z.enum(['ended', 'pause']),
    /** Ended by a withdrawal from the contract. */
    withdrawn: z.boolean(),
    /** From when it gives nothing. */
    from: z.number().int(),
    /** When it gives again; null when it does not, or nobody knows. */
    until: z.number().int().nullable(),
  })
  .strict();
export type MembershipChange = z.infer<typeof changeSchema>;
export type MembershipChangeListener = (change: MembershipChange) => Promise<void>;

export interface MembershipChanges {
  /** Hears every change from now on. */
  on(listener: MembershipChangeListener): void;
  /** Tells what this membership now is, if it is one of the above and was not told. */
  tell(membership: Membership, how?: { withdrawn?: boolean }): Promise<boolean>;
}

/** The change a membership is now, or null. */
export function changeOf(membership: Membership, how: { withdrawn?: boolean } = {}): MembershipChange | null {
  const base = { membershipId: membership.id, connectionId: membership.connectionId, appKey: membership.appKey, membersTable: membership.membersTable, memberKey: membership.memberKey, personKey: membership.customerKey, mode: membership.mode };
  if (membership.status === 'ended') return { ...base, what: 'ended', withdrawn: how.withdrawn === true, from: membership.endedAt ?? membership.updatedAt, until: null };
  if (membership.pauseFrom !== null) return { ...base, what: 'pause', withdrawn: false, from: membership.pauseFrom, until: membership.pauseUntil };
  return null;
}

const TOLD: Readonly<Record<MembershipChange['what'], MembershipNoticeKind>> = { ended: 'told-ended', pause: 'told-pause' };

export function createMembershipChanges(deps: {
  meta: MetaDb;
  enqueue: (input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown>;
  registry?: JobRegistry | undefined;
}): MembershipChanges {
  const listeners: MembershipChangeListener[] = [];
  deps.registry?.registerJobHandler(MEMBERSHIPS_CHANGED_JOB, changeSchema, async (change) => {
    for (const listener of listeners) await listener(change);
  }, { internal: true });
  return {
    on: (listener) => void listeners.push(listener),
    async tell(membership, how) {
      const change = listeners.length === 0 ? null : changeOf(membership, how);
      if (change === null) return false;
      const repo = membershipsRepo(deps.meta);
      // An end is once. A pause may be taken back and booked again for the same day: told once for each state the membership is in.
      const about = change.what === 'ended' ? change.from : membership.version;
      if (await repo.noticeSent(change.membershipId, TOLD[change.what], about)) return false;
      // Queued first, marked after: a server stopped between the two tells it again, never not at all.
      await deps.enqueue({ kind: MEMBERSHIPS_CHANGED_JOB, payload: change, dedupeKey: `${MEMBERSHIPS_CHANGED_JOB}:${change.membershipId}:${change.what}:${String(about)}`, maxAttempts: 8 });
      await repo.takeNotice(change.membershipId, TOLD[change.what], about);
      return true;
    },
  };
}
