// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A desk's rights beyond reaching a ticket (`desk:<install>:reports` and the
 * rest), asked of the install whose table the desk is.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';

import { grantKeyOn } from '../installs/resolve.js';
import { appKeyOfTable } from '../leave/runtime.js';
import { appDeskPermission, type DeskAction } from '../rbac/permissions.js';

/** Whether this person holds one of a desk's rights, by its install. A table no app owns has none to hold. */
export async function holdsDeskRight(meta: MetaDb, request: Pick<FastifyRequest, 'can'>, connectionId: string, tableId: string, action: DeskAction): Promise<boolean> {
  const appKey = await appKeyOfTable(meta, connectionId, tableId);
  if (appKey === null) return false;
  return request.can(appDeskPermission(await grantKeyOn(meta, appKey, connectionId), action));
}
