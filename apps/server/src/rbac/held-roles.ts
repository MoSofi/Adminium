// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The roles a person holds NOW, for any check that reads roles rather than
 * the resolved permission set: an add-on's settings grant, a kiosk key, a
 * move a role may make.
 *
 * The resolver already suspends two kinds of held role, and a check that
 * reads `rolesForUser` directly must suspend them the same way, or it
 * hands out what the permission set withholds:
 *  - a role that is not offered (its app switched off, or every part of it);
 *  - a role that needs a second factor, held by someone who has none yet:
 *    it opens its app's screens and nothing else, so it unlocks no grant,
 *    key or move until the person sets one up.
 */
import { rolesRepo, usersRepo, type MetaDb, type Role } from '@adminium/meta';

import { offeredRoles } from './app-parts.js';

/** The person's held roles that count now: offered, and not waiting on a second factor. */
export async function heldRoles(meta: MetaDb, userId: string): Promise<Role[]> {
  const offered = await offeredRoles(meta, await rolesRepo(meta).rolesForUser(userId));
  return withSecondFactorRule(meta, userId, offered);
}

/** Drop the roles that wait on a second factor while the person has none; nobody else pays for the user read. */
async function withSecondFactorRule<R extends Pick<Role, 'secondFactor'>>(meta: MetaDb, userId: string, roles: readonly R[]): Promise<R[]> {
  if (!roles.some((role) => role.secondFactor)) return [...roles];
  if ((await usersRepo(meta).findById(userId))?.totpEnabled === true) return [...roles];
  return roles.filter((role) => !role.secondFactor);
}
