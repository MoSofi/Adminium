// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SOURCE DOOR. A course's gate opens lessons to
 * whoever a row holds them for — an enrolment, a credit, an accepted
 * application, a class place (`publicAccess[].holds.rows`). The install check
 * keeps a browser from writing such a row. This door keeps the other writers
 * a person drives: the dashboard, a bulk edit, an undo and a person's own
 * file. Making a row of such a table, or moving a column a source reads of
 * one (whose row it is, its state, the course it names, the moment a drip
 * counts from), is for a holder of the install's enrol right
 * (`holds:<grantKey>:enrol`, given by the app's role as `holds:@:enrol`). The
 * Super Admin passes, as every right lets them.
 *
 * Not asked: the payments engine, the memberships door, the app's own rules,
 * hooks and actions, an add-on's ledger, an app's sample or seed rows, and
 * the public door (held by the install check). A removal is not asked: it
 * opens nothing.
 */
import { holdsSources } from '@adminium/manifest';
import { appTablesRepo, type ManifestsRepo, type MetaDb } from '@adminium/meta';

import { ForbiddenError } from '../errors.js';
import { grantKeyOn } from '../installs/resolve.js';
import { sameStored } from '../memberships/gate.js';
import { appHoldsEnrolPermission } from '../rbac/permissions.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import type { ResolvedTable } from './identifiers.js';
import type { Row } from './mask.js';
import type { WriteContext } from './write-context.js';

export type SourceDoorWrite =
  | { action: 'delete' }
  /** A create's values, where the writer has them: the guardian links' guard reads them (`guardian-links.ts`). */
  | { action: 'create'; values?: readonly Row[] | undefined }
  | {
      action: 'update';
      values: readonly Row[];
      stored?: readonly (Row | null | undefined)[] | undefined;
      /** The one row a single change changes, as stored, read only when a door asks (the caller had none to hand). */
      load?: (() => Promise<Row | null>) | undefined;
    };

export type HoldsSourceDoor = (target: { connectionId: string; table: Pick<ResolvedTable, 'id'> }, context: WriteContext, write: SourceDoorWrite) => Promise<void>;

/** A write a person chose through a door that is not the public one: the writers the door asks. */
function asked(context: WriteContext): boolean {
  if (context.origin === 'dashboard' || context.origin === 'bulk' || context.origin === 'undo') return true;
  // A person's own file; an app's sample and seed rows carry history and are the app's.
  return context.origin === 'import' && context.stamps === 'left-out';
}

/** How to ask what the person behind the write may do; null when no person chose it. */
async function askerOf(context: WriteContext, meta: MetaDb): Promise<((permission: string) => Promise<boolean>) | null> {
  const actor = context.actor;
  if (actor?.kind !== 'user' && actor?.kind !== 'api-key') return null;
  const request = context.request;
  if (request !== null && request !== undefined && typeof request.can === 'function') return (permission) => request.can(permission);
  if (actor.kind !== 'user' || actor.id === null) return null;
  const set = await resolvePermissionSet(meta, { kind: 'user', id: actor.id, label: actor.label });
  return (permission) => Promise.resolve(permissionSetAllows(set, permission));
}

export function createHoldsSourceDoor(deps: { meta: MetaDb; manifests: Pick<ManifestsRepo, 'findById'> }): HoldsSourceDoor {
  // A stored manifest never changes under its id: what its gates read is worked out once.
  const sourcesOf = new Map<string, Promise<Map<string, Set<string>>>>();
  const sources = (manifestId: string) => {
    let found = sourcesOf.get(manifestId);
    if (found === undefined) {
      found = deps.manifests.findById(manifestId).then((installed) => holdsSources(((installed?.document as { publicAccess?: unknown[] } | undefined)?.publicAccess ?? []) as Parameters<typeof holdsSources>[0]));
      found.catch(() => sourcesOf.delete(manifestId));
      sourcesOf.set(manifestId, found);
    }
    return found;
  };

  return async (target, context, write) => {
    if (write.action === 'delete' || !asked(context)) return;
    const name = target.table.id.slice(target.table.id.lastIndexOf('.') + 1);
    const record = (await appTablesRepo(deps.meta).forConnection(target.connectionId)).find((one) => one.role === 'app' && one.state !== 'dropped' && one.tableName === name);
    if (record === undefined || record.manifestId === null) return;
    const read = (await sources(record.manifestId)).get(record.ref);
    if (read === undefined) return;
    let columns: string[] = [];
    if (write.action === 'update') {
      columns = [
        ...new Set(
          write.values.flatMap((values, index) => {
            const held = write.stored?.[index];
            return Object.keys(values).filter((column) => read.has(column) && (held === null || held === undefined || !sameStored(values[column], held[column])));
          }),
        ),
      ];
      if (columns.length === 0) return;
    }
    const can = await askerOf(context, deps.meta);
    if (can === null) return;
    if (await can(appHoldsEnrolPermission(await grantKeyOn(deps.meta, record.appKey, target.connectionId)))) return;
    throw new ForbiddenError(
      write.action === 'create' ? 'Enrolling someone is for a person who may enrol.' : 'Who a course is held for, and how, is changed only by a person who may enrol.',
      'FORBIDDEN',
      { reason: 'NO_HOLDS_ENROL_ACCESS', table: target.table.id, ...(columns.length === 0 ? {} : { columns }) },
    );
  };
}
