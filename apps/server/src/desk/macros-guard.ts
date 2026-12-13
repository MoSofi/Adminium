// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO WRITES A DESK'S SAVED REPLIES. The macros table is a setup table, edited
 * as any table under a person's grants, and one more right decides two things:
 *
 *  - A SHARED saved reply is everyone's, so making one, changing one, making
 *    one shared or deleting one is for a holder of the desk's macros right
 *    (`desk:<install>:macros`). Using one stays with anyone who may reply.
 *  - A PERSONAL one is its owner's alone: a person makes, changes and deletes
 *    their own, and one made with no owner is theirs. Another person's is the
 *    macros right's too.
 *
 * The Super Admin passes, as every right lets them. A write no person chose
 * (an app's sample, a rule, the public side) is not asked; an import is the
 * person who started it.
 */
import type { MetaDb } from '@adminium/meta';

import type { Row } from '../crud/mask.js';
import type { BeforeWriteEvent, HookTiming, RecordHooks, WriteAction, WriteContext, WriteTarget } from '../crud/write-service.js';
import { ForbiddenError } from '../errors.js';
import { grantKeyOn } from '../installs/resolve.js';
import { appKeyOfTable } from '../leave/runtime.js';
import { appDeskPermission } from '../rbac/permissions.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import { textOf } from './door-rows.js';

/** The ticket table of the desk whose saved replies this table is. */
function deskOfMacros(target: Pick<WriteTarget, 'view' | 'table'>): string | null {
  for (const table of target.view?.model?.tables ?? []) if (table.desk !== undefined && table.desk.tables.macros === target.table.id) return table.id;
  return null;
}

/** The person behind a write, and how to ask what they may do; null when no person chose it. */
async function askerOf(context: WriteContext, meta: MetaDb): Promise<{ userId: string | null; can: (permission: string) => Promise<boolean> } | null> {
  if (context.origin === 'public' || context.origin === 'desk') return null;
  const actor = context.actor;
  if (actor?.kind !== 'user' && actor?.kind !== 'api-key') return null;
  const userId = actor.kind === 'user' ? actor.id : null;
  const request = context.request;
  if (request !== null && request !== undefined && typeof request.can === 'function') return { userId, can: (permission) => request.can(permission) };
  if (context.origin !== 'import' || actor.kind !== 'user' || actor.id === null) return null;
  const set = await resolvePermissionSet(meta, { kind: 'user', id: actor.id, label: actor.label });
  return { userId, can: (permission) => Promise.resolve(permissionSetAllows(set, permission)) };
}

/** Whose a row is, and whether it is everyone's. */
const shapeOf = (row: Row | null) => (row === null ? null : { shared: textOf(row['scope']) !== 'personal', owner: textOf(row['owner_user_id']) });

export function withDeskMacrosGuard(inner: RecordHooks, deps: { meta: MetaDb }): RecordHooks {
  return {
    async wants(timing: HookTiming, action: WriteAction, target: WriteTarget, context: WriteContext): Promise<boolean> {
      if (await inner.wants(timing, action, target, context)) return true;
      return timing === 'before' && deskOfMacros(target) !== null;
    },
    async before(event: BeforeWriteEvent): Promise<void> {
      if (await inner.wants('before', event.action, event.target, event.context)) await inner.before(event);
      const tickets = deskOfMacros(event.target);
      if (tickets === null) return;
      const asker = await askerOf(event.context, deps.meta);
      if (asker === null) return;
      const { action, values, record, target } = event;
      // A personal one made with no owner is its maker's.
      if (action === 'create' && values['scope'] === 'personal' && textOf(values['owner_user_id']) === null && asker.userId !== null && target.table.columns.has('owner_user_id')) values['owner_user_id'] = asker.userId;
      const was = shapeOf(record);
      const will = action === 'delete' ? null : shapeOf({ ...(record ?? {}), ...values });
      const mine = (shape: { shared: boolean; owner: string | null } | null) => shape === null || (!shape.shared && shape.owner !== null && shape.owner === asker.userId);
      if (mine(was) && mine(will)) return;
      const appKey = await appKeyOfTable(deps.meta, target.connectionId, tickets);
      const allowed = appKey !== null && (await asker.can(appDeskPermission(await grantKeyOn(deps.meta, appKey, target.connectionId), 'macros')));
      if (!allowed) throw new ForbiddenError('A shared saved reply, or another person’s, is changed only by a person who may manage saved replies.', 'FORBIDDEN', { reason: 'NO_DESK_MACROS_ACCESS' });
    },
    after: (event) => inner.after(event),
  };
}
