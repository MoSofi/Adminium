// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE DOOR'S FIRST QUESTION, shared by its routes: the install first, then
 * that install's `people:<grantKey>:manage`, then the right to read the app's
 * table of people. Somebody without the grant learns nothing of the app.
 */
import type { InstalledManifest, manifestsRepo } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { ConflictError, ForbiddenError, NotFoundError } from '../../errors.js';
import { grantKeyOf, resolveInstall, selectorOf, splitInstallKey } from '../../installs/resolve.js';
import { peopleDoorOf, type PeopleDoor } from '../../people-accounts/guard.js';
import { personTableOf, type PeopleDeps, type PersonTable } from '../../people-accounts/service.js';
import { appPeoplePermission } from '../../rbac/permissions.js';

/** An app's key, with a later install's slug: `hr~kiln`. */
export const doorKey = z.string().regex(/^[a-z][a-z0-9-]{1,79}(~[a-z0-9][a-z0-9-]{0,39})?$/, 'an app key');

type Manifests = ReturnType<typeof manifestsRepo>;

/** The install first, then that install's grant. Somebody with no grant learns nothing of the app. */
export async function peopleDoorFor(deps: PeopleDeps, manifests: Manifests, request: FastifyRequest, key: string): Promise<{ door: PeopleDoor; person: PersonTable }> {
  const refuse = () => new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_PEOPLE_ACCESS', appKey: key });
  const may = (grantKey: string): Promise<boolean> => request.can(appPeoplePermission(grantKey));
  let found: InstalledManifest | null;
  try {
    found = await resolveInstall(manifests, splitInstallKey(key).key, selectorOf(request, key), { kind: 'app', reaches: (one) => may(grantKeyOf(one.row)), unreached: refuse });
  } catch (error) {
    if (error instanceof ConflictError || error instanceof ForbiddenError) throw error;
    throw refuse();
  }
  if (found === null || !(await may(grantKeyOf(found.row)))) throw refuse();
  const door = peopleDoorOf(found);
  if (door === null) throw new NotFoundError('This app keeps no staff accounts.');
  const person = await personTableOf(deps, door);
  if (person === null) throw new NotFoundError('This app\'s table of people is not there.');
  // The grant says what the door does; reading the person's row is the table's own right.
  if (!(await request.can(`table:${person.connectionId}:${person.table.id}:read`))) throw refuse();
  return { door, person };
}
