// SPDX-License-Identifier: MIT
/**
 * WHETHER WHOEVER MAKES A MOVE COULD MAKE A CHANGE THEMSELVES.
 *
 * A move may hand a value over to rows of another table (`crud/exchange.ts`).
 * Those rows are named by the row that moves, so without this a role that may
 * approve requests, and change no shift, would change any shift there is by
 * approving a request that names it. So each change is asked of the mover as
 * a change of that row through its own page is: the update of the table, the
 * rows their role reaches, the columns and the values their update may write,
 * a person or a link they may name.
 *
 * A person and an API key are asked. A visitor is always refused: a customer's
 * key has no update of a staff table to show. A move Adminium makes by itself
 * (a timed one, a rule's) has nobody to ask: the app or the owner wrote it.
 */
import { apiKeysRepo, type MetaDb } from '@adminium/meta';

import { permissionSetAllows, resolvePermissionSet, type PermissionSet } from '../rbac/resolver.js';
import { assertMovedFrom, assertWithinLimit, updateLimitOf } from '../rbac/update-limits.js';
import type { Row } from './mask.js';
import { rowLimitContextOf, venueDayOf } from './row-limit-context.js';
import { fetchVisible, rowRefinement } from './row-limit.js';
import { assertLinksReached, assertLinksToUnreadTables, assertStaffColumns } from './row-writes.js';
import type { WriteActor, WriteTarget } from './write-context.js';

/** What the mover may do to one row: refused by the word, or allowed, with the reach its statement still holds the row to. */
export type MoverAnswer = { refused: 'no-update' | 'not-reached' } | { refused: null; refine?: ReturnType<typeof rowRefinement> };

/** Asks whether `actor` may change the row at `pk` of `target`'s table to `values`; throws what names a column they may not write. */
export type MoverMayChange = (target: WriteTarget, actor: WriteActor | null, change: { pk: Row; before: Row | null; values: Row }) => Promise<MoverAnswer>;

/** Whether this signed-in person may read the row at `pk` of `target`'s table; on the handle of the save that asks. */
export type PersonReads = (target: WriteTarget, actor: WriteActor, pk: Row) => Promise<boolean>;

export function personReads(meta: MetaDb): PersonReads {
  return async (target, actor, pk) => {
    if (actor.kind !== 'user' || actor.id === null) return false;
    const set = await resolvePermissionSet(meta, { kind: 'user', id: actor.id, label: actor.label });
    if (set === null || !permissionSetAllows(set, `table:${target.connectionId}:${target.table.id}:read`)) return false;
    const rows = await rowLimitContextOf(meta, set, target.connectionId, target.view.model);
    return rows === null || (await fetchVisible(rows, target.db, target.table, pk, 'read')) !== undefined;
  };
}

export function moverMayChange(meta: MetaDb): MoverMayChange {
  const setOf = async (actor: WriteActor): Promise<PermissionSet | null> => {
    if (actor.id === null) return null;
    if (actor.kind === 'user') return resolvePermissionSet(meta, { kind: 'user', id: actor.id, label: actor.label });
    if (actor.kind !== 'api-key') return null;
    const key = await apiKeysRepo(meta).findById(actor.id);
    return key === null ? null : resolvePermissionSet(meta, { kind: 'api-key', id: actor.id, label: actor.label, roleId: key.roleId, madeBy: key.createdBy });
  };
  return async (target, actor, { pk, before, values }) => {
    if (actor !== null && (actor.kind === 'system' || actor.kind === 'automation')) return { refused: null };
    const set = actor === null ? null : await setOf(actor);
    const { connectionId, table, db } = target;
    if (set === null || !permissionSetAllows(set, `table:${connectionId}:${table.id}:update`)) return { refused: 'no-update' };
    const model = target.view.model;
    const rows = await rowLimitContextOf(meta, set, connectionId, model);
    // A row out of reach and a row that is gone are answered alike, as everywhere.
    if (rows !== null && (await fetchVisible(rows, db, table, pk, 'update')) === undefined) return { refused: 'not-reached' };
    if (before === null) return { refused: null };
    const limit = updateLimitOf(set, connectionId, table.id);
    assertWithinLimit(limit, table.id, values, before);
    assertMovedFrom(limit, table.id, before, values);
    await assertLinksReached(rows, db, table.id, values, before);
    await assertLinksToUnreadTables(model, connectionId, { reads: (id) => permissionSetAllows(set, `table:${connectionId}:${id}:read`), userId: actor!.kind === 'user' ? actor!.id : null, today: () => venueDayOf(meta, connectionId) }, db, table.id, values, before);
    await assertStaffColumns(rows, meta, db, model, table.id, values, before, { connectionId });
    return { refused: null, refine: rowRefinement(rows, db, table, 'update') };
  };
}
