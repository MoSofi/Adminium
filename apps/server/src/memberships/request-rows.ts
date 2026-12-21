// SPDX-License-Identifier: MIT
/**
 * A SERIOUS-REASON CANCEL, TOLD TO THE APP (the app's `memberships.requests`).
 *
 * The app takes the proof: it mails the member a way to send one, and deletes
 * what they sent once the owner decided. For that it needs two moments and
 * nothing else. The engine keeps one row per request in a table of the app's:
 * made `open` when the request opens, moved to `decided` when the owner
 * decided, whichever way. The row holds the request's ref and its membership.
 * It never holds the reason, how or from which address it came, or what was
 * decided: a serious reason is often a medical one, and staff who read the
 * app's tables are not told.
 *
 * A request exists only where the cancel matched one membership by itself, or
 * where staff recorded a letter on one; a cancel nobody could match has no
 * request, so no row and no way to send a file. Who the app writes to is the
 * membership's address on file, read through the row's membership, never an
 * address somebody typed on the cancel page.
 *
 * A row that could not be written now is written by the hourly run.
 */
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, type Membership, type MembershipCancelRequest } from '@adminium/meta';

import { mirrorRequestRow, type MirrorDeps } from './mirror.js';
import { entryOf } from './plans.js';

/** Brings one request's row to what the request is. False where the app keeps none, or it stands right already. */
export async function tellRequest(deps: MirrorDeps, entry: Pick<MembershipEntry, 'members' | 'requests'>, membership: Membership, request: MembershipCancelRequest): Promise<boolean> {
  if (entry.requests === undefined || membership.memberKey === null) return false;
  const state = request.state === 'open' ? 'open' : 'decided';
  if (request.rowState === state) return false;
  // Decided before the app was ever told it opened: there is nothing it could hold.
  if (state === 'decided' && request.rowKey === null) return false;
  const rowKey = await mirrorRequestRow(deps, { members: entry.members, requests: entry.requests }, membership, { ref: request.id, rowKey: request.rowKey, state });
  return membershipsRepo(deps.meta).requestTold(request.id, rowKey, state);
}

/** The requests on a connection whose rows do not say yet what they are. One that fails is tried again by the next run. */
export async function tellRequests(deps: MirrorDeps, connectionId: string): Promise<{ told: number; failed: number }> {
  const repo = membershipsRepo(deps.meta);
  const tally = { told: 0, failed: 0 };
  for (const request of await repo.requestsToTell(connectionId)) {
    try {
      const membership = await repo.get(request.membershipId);
      const entry = membership === null ? null : await entryOf(await repo.settingsFor(membership));
      if (membership !== null && entry !== null && (await tellRequest(deps, entry, membership, request))) tally.told += 1;
    } catch {
      tally.failed += 1;
    }
  }
  return tally;
}
