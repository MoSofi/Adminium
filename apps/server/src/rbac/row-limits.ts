// SPDX-License-Identifier: MIT
/**
 * Grants that may not reach every row.
 *
 * A role can say its read, its update or its delete of a table reaches only
 * some rows: the ones the person owns, the ones of the teams they lead, the
 * ones nobody owns yet, and — on top — only while a column holds some value.
 * The limit is stored on the role's matrix row for that table, beside the
 * action it narrows (`TableActions.rowLimit.<action>`). Whose a row is, is
 * the table's own word (`table.belongs`); this file knows only what each role
 * asks for. The test itself is built in `crud/row-limit.ts`.
 *
 * WHO IS LIMITED, action by action. As with a column limit: a person is held
 * to a row limit for an action only when every role that gives them that
 * action on the table is limited for it. Another role with a plain grant
 * lifts it, and Super Admin is never limited. Within ONE role a limit on a
 * table stands over that role's own wider grant ("every table" beside "deals:
 * the person's own" reads every table, and their own deals).
 *
 * TWO LIMITED ROLES are never blended. Each role's reach is its own test, and
 * the person reaches a row when any ONE role's whole test passes: a role that
 * reaches the team's rows while they are open, and another that reaches the
 * person's own rows always, do not add up to "the team's rows always". ONE
 * role may name several reaches for an action, and they are held the same
 * way: each its own whole test, any one enough.
 */
import { rowReachList, type RolePermission, type RowReach, type TableActions } from '@adminium/meta';

import { grantApplies, isGranted } from './permissions.js';

export type { RowReach };

/**
 * The actions a row limit narrows. A create makes a new row: it is held by
 * the links and the people it names. `history` has no limit of its own: a
 * role reads the history of the rows that very role reads, so whoever leads
 * one place and works at another reads both rotas, and the history of the
 * first alone.
 */
export const ROW_ACTIONS = ['read', 'update', 'delete', 'history'] as const;
export type RowAction = (typeof ROW_ACTIONS)[number];

/** One limited grant, as the resolver collected it. */
export interface LimitedRows {
  /** The grant it narrows, `table:<connectionId>:<table>:<action>`. */
  grant: string;
  reach: RowReach;
}

/**
 * What ONE role says of an action: the grants of it that a limit narrows,
 * and every other grant the role holds. Kept role by role, because a role
 * that limits a table and also holds a grant wide enough to cover it (an
 * editor's "every table", with deals narrowed to the person's own) means its
 * narrower word there: within a role, the limit on a table stands over that
 * role's own wider grant. Only ANOTHER role's plain grant lifts it.
 */
export interface RoleRows {
  limited: readonly LimitedRows[];
  /** Every grant the role holds except this action's grants a limit narrows. */
  unlimited: ReadonlySet<string>;
}

/** A person's row limits, per action, role by role; an action no role limits is absent. */
export type RowLimits = Partial<Record<RowAction, readonly RoleRows[]>>;

/**
 * Who the person is to a row: themselves, and the people they reach by
 * leading a team. Read once with the permission set. An API key is nobody
 * (`userId: null`): it owns no row and leads no team.
 */
export interface RowReachOf {
  userId: string | null;
  /** Every other member of every team the person leads. Empty unless a limit of theirs asks for the team's rows. */
  ledIds: readonly string[];
  /** The list above was cut at the most people a reach may hold. */
  capped?: true;
}

/**
 * How far one matrix row's `action` reaches, when the row grants it with a
 * limit: one reach, or several of which any one is enough (an account
 * manager's every won deal, and an open one he is listed on). Null when the
 * row grants it plainly, or not at all.
 */
export function rowReachOfRow(row: RolePermission, action: RowAction): readonly RowReach[] | null {
  if (row.resourceKind !== 'table') return null;
  const actions = row.actions as TableActions;
  if (actions[action] !== true) return null;
  const reaches = rowReachList(actions.rowLimit?.[action === 'history' ? 'read' : action]);
  return reaches.length === 0 ? null : reaches;
}

/**
 * The reaches this person's `action` on one table is held to, one per limit
 * of a limited role, or null when it is not held to any: Super Admin, a
 * person none of whose roles limits it there, and a person one of whose
 * OTHER roles grants it plainly. A table id that is no part of a permission
 * (it cannot be granted, so nobody reads it) answers no limit: there is
 * nothing to reach.
 */
export function rowReachesOf(
  set: { superAdmin?: boolean; rowLimits?: RowLimits | undefined; named?: ReadonlySet<string> | undefined },
  connectionId: string,
  tableId: string,
  action: RowAction,
): readonly RowReach[] | null {
  const roles = set.rowLimits?.[action];
  if (set.superAdmin === true || roles === undefined) return null;
  const permission = `table:${connectionId}:${tableId}:${action}`;
  const reaches: RowReach[] = [];
  for (const role of roles) {
    const matching = role.limited.filter((entry) => grantApplies(entry.grant, permission, set.named));
    if (matching.length > 0) reaches.push(...matching.map((entry) => entry.reach));
    // A role with no limit on this table that grants the action: every row, and nothing more to ask.
    else if (isGranted(role.unlimited, permission, set.named)) return null;
  }
  return reaches.length === 0 ? null : reaches;
}

/**
 * Whether ONE of the person's roles may make this write to the table (`create`
 * or `update`) and is held to no rows of it there: neither its update nor its
 * read is limited. Then that role's reach is every row, and the narrower reach
 * of another role they hold never cuts it: a person gets, for each action, the
 * widest reach any of their roles gives.
 */
export function aRoleWritesUnheld(
  set: { superAdmin?: boolean; rowLimits?: RowLimits | undefined; named?: ReadonlySet<string> | undefined },
  connectionId: string,
  tableId: string,
  action: 'create' | 'update',
): boolean {
  if (set.superAdmin === true) return true;
  const lists = ROW_ACTIONS.map((one) => set.rowLimits?.[one]);
  const roles = lists.find((list) => list !== undefined);
  if (roles === undefined) return true;
  const permission = (one: string) => `table:${connectionId}:${tableId}:${one}`;
  /** This role's word on an action: held to some rows, or not. */
  const held = (index: number, one: RowAction): boolean => (set.rowLimits?.[one]?.[index]?.limited ?? []).some((entry) => grantApplies(entry.grant, permission(one), set.named));
  return roles.some((role, index) => {
    // A grant of the action a limit narrows is not in `unlimited`, and is held anyway.
    return isGranted(role.unlimited, permission(action), set.named) && !held(index, 'update') && !held(index, 'read');
  });
}

/** Whether any limit this person holds asks for the rows of the teams they lead. */
export function asksForTeam(limits: RowLimits | undefined): boolean {
  return ROW_ACTIONS.some((action) => (limits?.[action] ?? []).some((role) => role.limited.some((entry) => entry.reach.reach === 'team')));
}

/**
 * Every reach that makes a row of the table this person's OWN, from any role:
 * by the table's own ways, or through an app's row that is theirs. A wider
 * reach of another role adds nothing and is not here: on a special table a
 * grant of every row, however it came to be given, reaches none.
 */
export function ownReachesOf(set: { rowLimits?: RowLimits | undefined; named?: ReadonlySet<string> | undefined }, connectionId: string, tableId: string, action: RowAction): readonly RowReach[] {
  const permission = `table:${connectionId}:${tableId}:${action}`;
  return (set.rowLimits?.[action] ?? []).flatMap((role) => role.limited.filter((entry) => entry.reach.reach === 'own' && entry.reach.unowned !== true && grantApplies(entry.grant, permission, set.named)).map((entry) => entry.reach));
}

/**
 * Every reach through the app's own rows (`host`, plan 92 LA18) that this
 * person's `action` on a table carries, from any role, whether or not
 * another role grants the action plainly: on a forms add-on's tables a quiz
 * is reached ONLY by such a reach, so a plain grant beside it never stands
 * in for it.
 */
export function hostReachesOf(set: { superAdmin?: boolean; rowLimits?: RowLimits | undefined; named?: ReadonlySet<string> | undefined }, connectionId: string, tableId: string, action: RowAction): readonly RowReach[] {
  if (set.superAdmin === true) return [];
  const permission = `table:${connectionId}:${tableId}:${action}`;
  return (set.rowLimits?.[action] ?? []).flatMap((role) => role.limited.filter((entry) => entry.reach.host !== undefined && grantApplies(entry.grant, permission, set.named)).map((entry) => entry.reach));
}
