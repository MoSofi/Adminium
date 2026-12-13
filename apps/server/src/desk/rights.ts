// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A desk's rights beyond reaching a ticket (`desk:<install>:reports` and the
 * rest), asked of the install whose table the desk is.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';

import { grantKeyOn, installOnConnection, installsOf } from '../installs/resolve.js';
import { appKeyOfTable } from '../leave/runtime.js';
import { privacyScopeOf } from '../privacy/scope.js';
import { appDeskPermission, type DeskAction } from '../rbac/permissions.js';

/** Whether this person holds one of a desk's rights, by its install. A table no app owns has none to hold. */
export async function holdsDeskRight(meta: MetaDb, request: Pick<FastifyRequest, 'can'>, connectionId: string, tableId: string, action: DeskAction): Promise<boolean> {
  const appKey = await appKeyOfTable(meta, connectionId, tableId);
  if (appKey === null) return false;
  return request.can(appDeskPermission(await grantKeyOn(meta, appKey, connectionId), action));
}

/**
 * Whether this person may find, export and erase the desk's customers: the
 * privacy action reaches this desk's install (`privacy:@:people` on one of its
 * roles), or the whole workspace (`privacy.manage`, or a Team-page role that
 * carries it). What the privacy routes would refuse, the desk's screens leave
 * out.
 */
export async function holdsDeskPrivacy(meta: MetaDb, userId: string, connectionId: string, tableId: string): Promise<boolean> {
  const scope = await privacyScopeOf(meta, userId);
  if (scope === null) return false;
  if (scope.apps === null) return true;
  const appKey = await appKeyOfTable(meta, connectionId, tableId);
  if (appKey === null) return false;
  const install = await installOnConnection(installsOf(meta), appKey, connectionId);
  return install !== null && scope.apps.has(install.row.id);
}
