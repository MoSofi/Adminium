// SPDX-License-Identifier: MIT
/**
 * Roles & permissions data layer over `/api/v1/roles` and
 * `/api/v1/permissions/catalog`.
 *
 * ONLY GRANTABLE PERMISSIONS EVER REACH THE MATRIX. `@adminium/meta`'s
 * `RESERVED_SYSTEM_ACTION_KEYS` — `webhooks.manage`, `sql.run` — are deferred
 * features with ZERO enforcement points in v1: no route and no realtime authorizer checks them. They stay in
 * the closed grammar so stored grants keep round-tripping, but offering one in
 * a permissions UI would let an admin believe they had restricted something
 * that is not checked anywhere, which is worse than no control at all. The
 * catalog endpoint is authored from `GRANTABLE_SYSTEM_ACTION_KEYS` for exactly
 * this reason; {@link catalogPermissions} filters them out a SECOND time on the
 * way in, because this file cannot import the constant (the dashboard has no
 * `@adminium/meta` dependency) and a silent server-side drift would otherwise
 * render as a working switch.
 *
 * SYNC NOTE: {@link RESERVED_GRANTS} is the copied mirror of that list
 * (`packages/meta/src/schema/json-payloads.ts`), with `<area>.<verb>` spelled
 * as the `system:<area>:<verb>` grant string the matrix rows are keyed by.
 * Move a key out of both in the same change that lands its first enforcement
 * point.
 */
import { queryOptions } from '@tanstack/react-query';
import type { PermissionGrant, PermissionMatrixPermission } from '@adminium/ui';

import { ApiError, api } from '../app/api.js';

/** The role whose column is hard-locked: `PUT /roles/:id/permissions` 409s. */
export const SUPER_ADMIN_SLUG = 'super-admin';

export interface RoleListItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isBuiltin: boolean;
  /** Users currently holding the role — the delete flow's whole problem. */
  memberCount: number;
  createdAt: number;
  updatedAt: number;
  /** The app whose manifest made the role; absent for every other role. */
  appKey?: string;
  /** Every part of its app the role belongs to is switched off: it gives nothing now, and is offered to nobody new. */
  partsOff?: true;
  /** Whether the viewer holds all of it, and so may change, delete, give or take it. The server decides each save. */
  mayChange?: boolean;
}

/** What the viewer could give a role: everything, or these grants. */
export interface RoleGrantable {
  all: boolean;
  grants: string[];
}

/** May the viewer tick this permission on a role? Not known yet reads as yes: the server still decides. */
export function mayGrant(grantable: RoleGrantable | undefined, key: string): boolean {
  if (grantable === undefined || grantable.all || grantable.grants.includes(key)) return true;
  return /^app:[^:]+:staff$/.test(key) && grantable.grants.includes('app:*:staff');
}

/** The server's refusal of a role or permission above the person asking. */
export function isRoleRefusal(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && (error.details as { reason?: unknown } | null | undefined)?.reason === 'role-above-you';
}

/** Row-header grouping (presentation only) — mirrors `permissionCategory`. */
export type PermissionCategory = 'access' | 'data' | 'workspace' | 'operations';

/** One catalog row: a grant string, an English label, and its group. */
export interface PermissionCatalogEntry {
  key: string;
  /**
   * The server's English fallback. The dashboard localizes by `key` where it
   * can (see `permissionLabel` in `RolesPage`) and falls back to this — which
   * is exactly what the endpoint's docblock asks for, and what keeps a key
   * added after this build from rendering as a raw dotted string.
   */
  label: string;
  category: PermissionCategory;
}

export interface PermissionCatalogReply {
  /** Grantable system actions only — never the full `SYSTEM_ACTION_KEYS`. */
  system: PermissionCatalogEntry[];
  /**
   * ACTION VOCABULARIES, not rows: `['read', 'create', …]` and
   * `['view', 'edit']`. They describe how a `table:`/`page:` grant is spelled
   * once a connection and a table are known — the catalog cannot enumerate
   * those rows without the schema, so the matrix carries the system rows only
   * and these are here for whoever builds the per-table editor.
   */
  tableActions: string[];
  pageActions: string[];
  /** Each app install that declares shipping, one entry per copy. Absent from a server older than this screen. */
  shippingApps?: ShippingAppEntry[];
}

/** One app install whose labels a role can be given rights on. */
export interface ShippingAppEntry {
  /** The name its grants use: `shop`, or `shop~kiln` for a later copy. */
  grantKey: string;
  name: string;
  connectionName: string | null;
}

// --- the grammar + the reserved filter (pure) --------------------------------

/** Copied mirror — see the header's SYNC NOTE. */
export const RESERVED_GRANTS: readonly string[] = [
  'system:webhooks:manage',
  // `system:translations:ai` left this list with the fill routes that check it.
  // `system:manifests:manage` left this list on 2026-08-29 with, when
  // the `/api/v1/add-ons` routes landed to enforce it, and
  // `system:automations:manage` on 2026-09-08 with, when the
  // `/api/v1/automations` routes landed to enforce IT. THIS FILE IS THE SILENT
  // HALF of that change: the dashboard cannot import `@adminium/meta` (the
  // dep-cruiser rule `dashboard-no-meta-adapters-llm` forbids it), so nothing
  // detects drift between this mirror and the real list — a key left here after
  // being un-reserved server-side is dropped by `catalogPermissions()` below
  // and never appears in the matrix, with no error and no failing test.
  'system:sql:run',
];

const SYSTEM_GRANT = /^system:[^:\s/]+:[^:\s/]+$/;
const TABLE_GRANT = /^table:[^:\s/]+:[^:\s/]+:(read|create|update|delete|export|import|read_pii|history|\*)$/;
const PAGE_GRANT = /^page:[^:\s/]+:(view|edit|\*)$/;
const APP_GRANT = /^app:[^:\s/]+:staff$/;
const SHIPPING_GRANT = /^shipping:([^:\s/*]+):(book|cancel|customs)$/;

/**
 * Does this string parse as a grant?
 *
 * The matrix's row identity is a `PermissionGrant` template-literal type, and
 * a catalog row arrives as a plain string — so something has to decide, and a
 * blind cast would let a malformed row become a switch that saves a grant the
 * server then rejects for the whole role. Deny-by-default, like the server's
 * own parser.
 */
export function isPermissionGrant(key: string): key is PermissionGrant {
  return SYSTEM_GRANT.test(key) || TABLE_GRANT.test(key) || PAGE_GRANT.test(key) || APP_GRANT.test(key) || SHIPPING_GRANT.test(key);
}

/** A catalog entry that survived {@link catalogPermissions} — key is a grant. */
export interface GrantableCatalogEntry extends PermissionCatalogEntry {
  key: PermissionGrant;
}

/**
 * Catalog reply → matrix rows, with reserved and unparseable keys dropped and
 * duplicates collapsed onto their first appearance (which also fixes the group
 * order — `PermissionMatrix` groups by `category` in first-appearance order).
 *
 * `label` and `category` are handed back RAW; localizing them needs `t()`,
 * which this module deliberately does not import so the whole file stays
 * unit-testable without i18n. `RolesPage` maps them on the way into the
 * component.
 */
export function catalogPermissions(reply: PermissionCatalogReply): GrantableCatalogEntry[] {
  const rows: GrantableCatalogEntry[] = [];
  const seen = new Set<string>();
  for (const entry of reply.system) {
    const key = entry.key;
    if (seen.has(key)) continue;
    if (RESERVED_GRANTS.includes(key)) continue;
    if (!isPermissionGrant(key)) continue;
    seen.add(key);
    rows.push({ key, label: entry.label, category: entry.category });
  }
  return rows;
}

/** `PermissionMatrixPermission` is what the component wants; this is the join. */
/**
 * The every-page and every-table rows: the wildcard grants built-in roles are
 * seeded with, and the only data access this screen edits. One row per action
 * rather than per page or per table, because that is what an operator decides
 * about a ROLE ("may Editors delete records?"); narrower grants a role holds
 * for one page or one table are kept verbatim on save and counted by
 * {@link narrowDataGrantCount} so the screen can say they exist.
 */
export const DATA_ACCESS_GRANTS = [
  'page:*:view',
  'table:*:*:read',
  // Personal columns in clear, on every table. Never implied by another
  // row: the server does not let a `*` action stand for it.
  'table:*:*:read_pii',
  // What happened to a row, on the tables that keep that to who is given it. Never implied by another row either.
  'table:*:*:history',
  'table:*:*:create',
  'table:*:*:update',
  'table:*:*:delete',
  'table:*:*:export',
  'table:*:*:import',
  'page:*:edit',
] as const satisfies readonly PermissionGrant[];
export type DataAccessGrant = (typeof DATA_ACCESS_GRANTS)[number];

/**
 * The Apps rows: every app's staff screens (the row every role that could
 * open them was given when the grant arrived), then each installed app's —
 * and any other app a role already holds a grant for, so a grant is never
 * invisible here.
 */
export function appStaffRows(
  apps: readonly { key: string; label: string }[],
  grants: GrantMap,
): { key: PermissionGrant; app: { key: string; label: string } | null }[] {
  const named = new Map(apps.map((app) => [app.key, app.label]));
  for (const list of Object.values(grants)) {
    for (const key of list) {
      const match = /^app:([^:]+):staff$/.exec(key);
      if (match !== null && match[1] !== '*' && !named.has(match[1]!)) named.set(match[1]!, match[1]!);
    }
  }
  return [
    { key: 'app:*:staff', app: null },
    ...[...named.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([key, label]) => ({ key: `app:${key}:staff` as const, app: { key, label } })),
  ];
}

export const SHIPPING_RIGHTS = ['book', 'cancel', 'customs'] as const;
export type ShippingRight = (typeof SHIPPING_RIGHTS)[number];

/**
 * Three rows per app install that declares shipping, and per any other install
 * a role already holds one of these rights on, so a grant is never invisible.
 * A later copy has its own grant key, so its own rows. Two installs with one
 * name are told apart by their database.
 */
export function appShippingRows(
  apps: readonly ShippingAppEntry[],
  grants: GrantMap,
): { key: PermissionGrant; app: string; right: ShippingRight }[] {
  const byKey = new Map(apps.map((app) => [app.grantKey, app]));
  for (const list of Object.values(grants)) {
    for (const key of list) {
      const grantKey = SHIPPING_GRANT.exec(key)?.[1];
      if (grantKey !== undefined && !byKey.has(grantKey)) byKey.set(grantKey, { grantKey, name: grantKey, connectionName: null });
    }
  }
  const named = [...byKey.values()];
  const labelOf = (app: ShippingAppEntry): string =>
    named.filter((one) => one.name === app.name).length > 1 ? `${app.name} (${app.connectionName ?? app.grantKey})` : app.name;
  return named
    .map((app) => ({ grantKey: app.grantKey, label: labelOf(app) }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.grantKey.localeCompare(b.grantKey))
    .flatMap(({ grantKey, label }) => SHIPPING_RIGHTS.map((right) => ({ key: `shipping:${grantKey}:${right}` as const, app: label, right })));
}

/**
 * What a matrix save sends: the rows as edited, and every stored grant the
 * matrix does not draw (an app's refund, account or add-on-settings right).
 * The endpoint replaces the whole list, so one left out is taken away.
 */
export function grantsToSave(edited: readonly PermissionGrant[], stored: readonly string[]): string[] {
  return [...edited, ...stored.filter((key) => !isPermissionGrant(key))];
}

/** Page/table grants on ONE page or table — held, preserved, not drawn here. */
export function narrowDataGrantCount(grants: GrantMap): number {
  const wildcard = new Set<string>(DATA_ACCESS_GRANTS);
  let count = 0;
  for (const list of Object.values(grants)) {
    for (const key of list) {
      if ((key.startsWith('page:') || key.startsWith('table:')) && !wildcard.has(key)) count++;
    }
  }
  return count;
}

export function matrixRows(
  entries: readonly GrantableCatalogEntry[],
  label: (entry: GrantableCatalogEntry) => string,
  category: (entry: GrantableCatalogEntry) => string,
): PermissionMatrixPermission[] {
  return entries.map((entry) => ({
    key: entry.key,
    label: label(entry),
    category: category(entry),
  }));
}

// --- edit state (pure) -------------------------------------------------------

export type GrantMap = Readonly<Record<string, readonly PermissionGrant[]>>;

/**
 * One cell flip, immutably. Order is preserved for untouched roles so the
 * matrix does not re-key every column on every click.
 */
export function toggleGrant(
  grants: GrantMap,
  roleId: string,
  key: PermissionGrant,
  granted: boolean,
): GrantMap {
  const current = grants[roleId] ?? [];
  if (granted) {
    if (current.includes(key)) return grants;
    return { ...grants, [roleId]: [...current, key] };
  }
  if (!current.includes(key)) return grants;
  return { ...grants, [roleId]: current.filter((entry) => entry !== key) };
}

/**
 * Which roles have unsaved edits.
 *
 * This drives BOTH the save button and what the save actually sends: the API
 * is a full-matrix replace PER ROLE (`PUT /roles/:id/permissions`), so saving
 * every role on every click would rewrite — and audit-log — matrices nobody
 * touched. Set comparison rather than array comparison because a re-ordered
 * grant list is the same grant set.
 */
export function changedRoleIds(grants: GrantMap, baseline: GrantMap): string[] {
  const roleIds = new Set([...Object.keys(grants), ...Object.keys(baseline)]);
  const changed: string[] = [];
  for (const roleId of roleIds) {
    const current = new Set(grants[roleId] ?? []);
    const persisted = new Set(baseline[roleId] ?? []);
    if (current.size !== persisted.size || [...current].some((key) => !persisted.has(key))) {
      changed.push(roleId);
    }
  }
  return changed.sort();
}

/** Individual cell flips still pending — the save bar's count. */
export function pendingChangeCount(grants: GrantMap, baseline: GrantMap): number {
  const roleIds = new Set([...Object.keys(grants), ...Object.keys(baseline)]);
  let total = 0;
  for (const roleId of roleIds) {
    const current = new Set(grants[roleId] ?? []);
    const persisted = new Set(baseline[roleId] ?? []);
    for (const key of current) if (!persisted.has(key)) total++;
    for (const key of persisted) if (!current.has(key)) total++;
  }
  return total;
}

/**
 * `DELETE /roles/:id` — with the reassignment target when the role still has
 * members. The server 409s a populated role without it, which is the whole
 * reason the delete flow carries a picker.
 */
export function roleDeletePath(id: string, reassignTo: string | null): string {
  return reassignTo === null || reassignTo === ''
    ? `/api/v1/roles/${id}`
    : `/api/v1/roles/${id}?reassignTo=${encodeURIComponent(reassignTo)}`;
}

// --- queries + mutations -----------------------------------------------------

export const ROLES_QUERY_KEY = ['roles'] as const;

export function rolesQuery() {
  return queryOptions({
    queryKey: ROLES_QUERY_KEY,
    queryFn: async () => (await api.get<{ roles: RoleListItem[] }>('/api/v1/roles')).roles,
  });
}

export function roleGrantableQuery() {
  return queryOptions({
    queryKey: ['roles', 'grantable'] as const,
    queryFn: () => api.get<RoleGrantable>('/api/v1/roles/grantable'),
  });
}

export function permissionCatalogQuery() {
  return queryOptions({
    // The catalog is derived from a compiled-in closed set plus the connected
    // schema; it changes with a deploy or a remap, not with a navigation.
    queryKey: ['permissions', 'catalog'] as const,
    staleTime: 5 * 60_000,
    queryFn: () => api.get<PermissionCatalogReply>('/api/v1/permissions/catalog'),
  });
}

export function roleGrantsQuery(roleId: string) {
  return queryOptions({
    queryKey: ['roles', 'grants', roleId] as const,
    queryFn: async () =>
      (await api.get<{ roleId: string; grants: string[] }>(`/api/v1/roles/${roleId}/permissions`))
        .grants,
  });
}

export function createRole(body: { name: string; description?: string }): Promise<unknown> {
  return api.post<unknown>('/api/v1/roles', body);
}

export function renameRole(id: string, body: { name: string }): Promise<unknown> {
  return api.patch<unknown>(`/api/v1/roles/${id}`, body);
}

export function deleteRole(id: string, reassignTo: string | null): Promise<unknown> {
  return api.delete<unknown>(roleDeletePath(id, reassignTo));
}

export function putRoleGrants(id: string, grants: readonly string[]): Promise<unknown> {
  return api.put<unknown>(`/api/v1/roles/${id}/permissions`, { grants: [...grants] });
}

// --- which rows a role reaches -------------------------------------------------

/** How far one action of a role reaches on a table (`rowReachSchema` on the server). */
export interface RowReach {
  reach: 'own' | 'team' | 'all';
  unowned?: true;
  while?: { column: string; in: (string | number | boolean)[] };
  /** And only the rows this staff column names them in: set by an app, kept through every edit here. */
  by?: string;
  /** With `by`: the link to the row this one hangs off, whose `by` column alone judges the row. Set by an app, kept here. */
  via?: string;
  /** A change that does not count these listings (table ids): a helper listed on a deal changes nothing of it. Set by an app, kept here. */
  notThrough?: string | string[];
  /** Listings (table ids) counted only while their row holds a value: a teacher grades where the listing says so. Set by an app, kept here. */
  listedWhile?: ({ table: string; column: string; in: (string | number | boolean)[] } | { table: string; column: string; isNull: boolean })[];
}
export type RowAction = 'read' | 'update' | 'delete';
export const ROW_ACTIONS: readonly RowAction[] = ['read', 'update', 'delete'];
/** One reach for an action, or several of which any one is enough: an app may write a list (`rows.read: [ … ]`). */
export type RowLimit = Partial<Record<RowAction, RowReach | RowReach[]>>;

/** How a table says whose a row is. */
export type RowWay =
  | { kind: 'person'; column: string; label: string }
  | {
      kind: 'listing';
      table: string;
      label: string;
      dated: boolean;
      /** The listing counts only while this column of it holds one of `in`, or is empty (`isNull`) or not. */
      when?: { column: string; label: string; in?: string[]; isNull?: boolean };
    }
  | { kind: 'parent'; column: string; table: string; label: string };

export interface RoleRowsTable {
  /** The key a row limit is saved by: `<connectionId>/<tableId>`. */
  ref: string;
  connectionId: string;
  connectionName: string;
  tableId: string;
  label: string;
  private: boolean;
  ways: RowWay[];
  /** Every listing the table's rows are read through, its own or a parent's: how a reach's `notThrough` is said in words. */
  listings?: { table: string; label: string }[];
  granted: Record<RowAction, boolean>;
  /** Whether one of the role's own grants names this table; a limit is stored on such a grant. */
  own: boolean;
  limit: RowLimit | null;
}

export interface RoleRowsReply {
  roleId: string;
  locked: boolean;
  tables: RoleRowsTable[];
}

export function roleRowsQuery(roleId: string) {
  return queryOptions({
    queryKey: ['roles', 'rows', roleId] as const,
    queryFn: () => api.get<RoleRowsReply>(`/api/v1/roles/${roleId}/rows`),
  });
}

export interface PersonRef {
  id: string;
  name: string;
  sample: boolean;
}

export function peopleQuery() {
  return queryOptions({
    queryKey: ['people'] as const,
    staleTime: 60_000,
    queryFn: async () => (await api.get<{ people: PersonRef[] }>('/api/v1/people?limit=200')).people,
  });
}

export interface RowsPreview {
  reached: number;
  total: number;
  capped: boolean;
  liftedBy: string[];
}

/** "Dana would see 6 of 14": counted on the server as that person, under a limit that need not be saved yet. */
export function rowsPreviewQuery(input: { roleId: string; table: RoleRowsTable; userId: string; reach: RowReach | RowReach[] | null }) {
  return queryOptions({
    queryKey: ['roles', 'rows-preview', input.roleId, input.table.ref, input.userId, input.reach] as const,
    queryFn: () =>
      api.post<RowsPreview>('/api/v1/roles/rows/preview', {
        connectionId: input.table.connectionId,
        table: input.table.tableId,
        userId: input.userId,
        roleId: input.roleId,
        // No limit is "every row": asked as such, so the count and what lifts it still come back.
        reach: input.reach ?? { reach: 'all' },
      }),
  });
}

/** One action's reach as the editor holds it: every row, or a limit. A list of one is that one; a longer list is `null` here (see `severalOf`). */
export function reachOf(limit: RowLimit | null | undefined, action: RowAction): RowReach | null {
  const written = limit?.[action];
  if (written === undefined) return null;
  if (!Array.isArray(written)) return written;
  return written.length === 1 ? written[0]! : null;
}

/** An action's reaches when the app wrote more than one: shown in words and kept as written, never edited here. */
export function severalOf(limit: RowLimit | null | undefined, action: RowAction): RowReach[] | null {
  const written = limit?.[action];
  return Array.isArray(written) && written.length > 1 ? written : null;
}

/** A table's limit with one action's reach replaced; `null` when no action is limited any more. */
export function withReach(limit: RowLimit | null | undefined, action: RowAction, reach: RowReach | null): RowLimit | null {
  const next: RowLimit = { ...(limit ?? {}) };
  if (reach === null) delete next[action];
  else next[action] = reach;
  return Object.keys(next).length === 0 ? null : next;
}

/**
 * What a save of the row limits sends. A limit lives on a grant that names
 * its table, so a table the role reaches only through a wider grant ("read
 * every record") is first given grants of its own for the actions being
 * limited: within one role, the table's own word stands over the wider one.
 * A grant is only ever added for an action the role holds there already.
 */
export function rowLimitsSave(
  grants: readonly string[],
  tables: readonly RoleRowsTable[],
  draft: Readonly<Record<string, RowLimit | null>>,
): { grants: string[]; rows: Record<string, RowLimit | null> } {
  const next = new Set(grants);
  const rows: Record<string, RowLimit | null> = {};
  for (const table of tables) {
    if (!(table.ref in draft)) continue;
    const limit = draft[table.ref] ?? null;
    if (JSON.stringify(limit) === JSON.stringify(table.limit)) continue;
    if (limit === null) {
      rows[table.ref] = null;
      continue;
    }
    // Only an action the role already holds on the table is limited, and only that one is named for it: a limit kept for an
    // action the role lost since (unticked in the matrix) is dropped here, never turned back into the grant.
    const kept: RowLimit = {};
    for (const action of ROW_ACTIONS) {
      if (limit[action] === undefined || !table.granted[action]) continue;
      kept[action] = limit[action];
      next.add(`table:${table.connectionId}:${table.tableId}:${action}`);
    }
    rows[table.ref] = Object.keys(kept).length === 0 ? null : kept;
  }
  return { grants: [...next], rows };
}

export function putRoleRows(id: string, body: { grants: string[]; rows: Record<string, RowLimit | null> }): Promise<unknown> {
  return api.put<unknown>(`/api/v1/roles/${id}/permissions`, body);
}

