// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Hosted-apps data layer over `/api/v1/surfaces`
 * (`apps/server/src/routes/surfaces-admin/`).
 *
 * Shapes mirror the server's Zod replies (`routes/surfaces-admin/schema.ts`) —
 * the copied-mirror convention: change both together.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';

export type SurfaceSide = 'staff' | 'customer';
export type StaffPlacement = 'internal' | 'external';

/** A host mapped to one side of an app. */
export interface SurfaceAppTarget {
  appKey: string;
  side: SurfaceSide;
  /** Which instance this host serves; absent is the app's own mount. */
  instance?: string;
  /** Which customer surface of the install this host serves; absent is surface one. */
  surface?: string;
  /** The host the surface's mail links use. */
  primary?: true;
}

/** A host mapped to the add-on pages a stranger sees (`/x/…`): `/` sends a visitor to `home`. */
export interface SurfacePagesTarget {
  kind: 'pages';
  home: string;
}

export type SurfaceDomainTarget = SurfaceAppTarget | SurfacePagesTarget;

export function isPagesTarget(target: SurfaceDomainTarget): target is SurfacePagesTarget {
  return 'kind' in target && target.kind === 'pages';
}

/** Mirrors `surfaceSummary`. */
export interface SurfaceSummaryDto {
  appKey: string;
  side: SurfaceSide;
  /** URL prefix the surface serves under, e.g. `/apps/clients/staff`. */
  prefix: string;
  /** False = "predates the toolkit; internal placement unavailable". */
  navAvailable: boolean;
  navItems: number;
  /** Staff surfaces only; null on customer surfaces. */
  staffPlacement: StaffPlacement | null;
  /**
   * Staff surfaces only: which connection this surface reads. Null is unbound
   * — the app infers "the only connection serving", right on a
   * single-connection instance and a guess on any other.
   */
  connectionId: string | null;
  /** Customer surfaces only: the newest live bound key, or null. */
  boundKey: { id: string; name: string; prefix: string } | null;
  /**
   * The operator's own name for this app, or null when they have set none.
   * Null is what makes the field render EMPTY with {@link appName} as its
   * placeholder, rather than pre-filling a value nobody chose — which the
   * next save would then freeze in place.
   */
  nameOverride: string | null;
  /** What the app is called right now: the override, else its own label. */
  appName: string;
  /** Hosts currently mapped to this surface, normalized. */
  domains: string[];
}

/** One extra tenant of an app: `/apps/<appKey>/<slug>/<side>/`. */
export interface SurfaceInstance {
  slug: string;
  connectionId: string;
}

export interface SurfacesListReply {
  surfaces: SurfaceSummaryDto[];
  domains: Record<string, SurfaceDomainTarget>;
  instances: Record<string, SurfaceInstance[]>;
  /** The live forms' addresses (`/x/forms/<slug>`): what a pages host's home is picked from. A server before them sends none. */
  pageHomes?: string[] | undefined;
}

export const SURFACES_QUERY_KEY = ['surfaces'] as const;

export function surfacesQuery() {
  return queryOptions({
    queryKey: SURFACES_QUERY_KEY,
    queryFn: () => api.get<SurfacesListReply>('/api/v1/surfaces'),
  });
}

export function setStaffPlacement(
  appKey: string,
  staff: StaffPlacement,
): Promise<{ appKey: string; staff: StaffPlacement }> {
  return api.put<{ appKey: string; staff: StaffPlacement }>(
    `/api/v1/surfaces/${appKey}/placement`,
    { staff },
  );
}

/** `null` clears the binding and restores the single-connection inference. */
export function setStaffConnection(
  appKey: string,
  connectionId: string | null,
): Promise<{ appKey: string; connectionId: string | null }> {
  return api.put<{ appKey: string; connectionId: string | null }>(
    `/api/v1/surfaces/${appKey}/connection`,
    { connectionId },
  );
}

/** `null` clears the override; the app goes back to the name it was built with. */
export function setAppName(
  appKey: string,
  name: string | null,
): Promise<{ appKey: string; name: string | null }> {
  return api.put<{ appKey: string; name: string | null }>(`/api/v1/surfaces/${appKey}/name`, {
    name,
  });
}

/** Full-map write, like the domains editor — removing a row is saving without it. */
export function saveSurfaceInstances(
  instances: Record<string, SurfaceInstance[]>,
): Promise<{ instances: Record<string, SurfaceInstance[]> }> {
  return api.put<{ instances: Record<string, SurfaceInstance[]> }>(
    '/api/v1/surfaces/instances',
    { instances },
  );
}

export function saveSurfaceDomains(
  domains: Record<string, SurfaceDomainTarget>,
): Promise<{ domains: Record<string, SurfaceDomainTarget> }> {
  return api.put<{ domains: Record<string, SurfaceDomainTarget> }>('/api/v1/surfaces/domains', {
    domains,
  });
}

/* --- derived state (pure — unit-tested without a DOM) ---------------------- */

/** One editor row. The `key` is render identity, stable across host edits. */
export interface DomainRow {
  key: number;
  host: string;
  /** An app's side, or the add-on pages. */
  kind: 'app' | 'pages';
  appKey: string;
  side: SurfaceSide;
  /** Instance this host serves; `''` is the app's own mount. */
  instance: string;
  /** The customer surface it serves; `''` is surface one. Set on the app page's surfaces card, carried here. */
  surface?: string;
  /** The surface's mail links use this host. */
  primary?: boolean;
  /** The pages host's home page; `''` until one is picked. */
  home: string;
}

export function rowsFromDomains(domains: Record<string, SurfaceDomainTarget>): DomainRow[] {
  return Object.entries(domains)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([host, target], index) =>
      isPagesTarget(target)
        ? { key: index, host, kind: 'pages' as const, appKey: '', side: 'customer' as const, instance: '', home: target.home }
        : { key: index, host, kind: 'app' as const, instance: '', home: '', ...target },
    );
}

/**
 * The full-map body a row set saves. Later rows win a host collision here;
 * the server refuses real duplicates (same host after normalization) with a
 * named issue, so nothing silently drops server-side.
 */
export function domainsFromRows(rows: readonly DomainRow[]): Record<string, SurfaceDomainTarget> {
  const out: Record<string, SurfaceDomainTarget> = {};
  for (const row of rows) {
    const host = row.host.trim();
    if (host === '') continue;
    if (row.kind === 'pages') {
      out[host] = { kind: 'pages', home: row.home };
      continue;
    }
    out[host] = {
      appKey: row.appKey,
      side: row.side,
      // Omitted rather than empty: absent IS "the app's own mount", and the
      // server's schema takes no empty string for a slug.
      ...(row.instance === '' ? {} : { instance: row.instance }),
      // A customer side's surface and primary, kept as the surfaces card set them.
      ...(row.side !== 'customer' || row.surface === undefined || row.surface === '' ? {} : { surface: row.surface }),
      ...(row.side === 'customer' && row.primary === true ? { primary: true as const } : {}),
    };
  }
  return out;
}

/** One refused host, as the server's 422 named it. */
export interface DomainIssue {
  path: string;
  message: string;
  code: string;
}

/** Pull `details.issues` out of a failed domains write. */
export function domainIssuesFrom(error: unknown): DomainIssue[] {
  const details = (error as { details?: unknown } | null)?.details;
  const issues = (details as { issues?: unknown } | undefined)?.issues;
  if (!Array.isArray(issues)) return [];
  return issues.filter(
    (issue): issue is DomainIssue =>
      typeof issue === 'object' && issue !== null && typeof (issue as DomainIssue).message === 'string',
  );
}

/** Customer app keys, for the mint flow's optional binding. */
export function customerAppKeys(reply: SurfacesListReply): string[] {
  return reply.surfaces
    .filter((surface) => surface.side === 'customer')
    .map((surface) => surface.appKey)
    .sort();
}

/** One editor row. `key` is render identity, stable across edits. */
export interface InstanceRow {
  key: number;
  appKey: string;
  slug: string;
  connectionId: string;
}

export function rowsFromInstances(map: Record<string, SurfaceInstance[]>): InstanceRow[] {
  return Object.entries(map)
    .flatMap(([appKey, list]) => list.map((i) => ({ appKey, ...i })))
    .map((row, index) => ({ key: index, ...row }));
}

/**
 * Rows → the map the server takes. Blank rows are DROPPED rather than sent:
 * an operator who clicks "add" and then changes their mind should not be shown
 * a validation error about a row they never filled in.
 */
export function instancesFromRows(rows: InstanceRow[]): Record<string, SurfaceInstance[]> {
  const map: Record<string, SurfaceInstance[]> = {};
  for (const row of rows) {
    if (row.slug.trim() === '' || row.connectionId === '') continue;
    (map[row.appKey] ??= []).push({ slug: row.slug.trim(), connectionId: row.connectionId });
  }
  return map;
}

/* --- customer surfaces ----------------------------------------------------- */

export type SurfaceAudience = 'open' | 'signed-in' | 'group';

/** One customer surface of an install, as the surfaces card shows it. */
export interface CustomerSurfaceDto {
  id: string;
  /** The owner's name; null for surface one when none was given (the app's own name shows). */
  name: string | null;
  audience: SurfaceAudience;
  open: boolean;
  /** A skin package key; null for the shop's own look; absent for the install's own. */
  skin?: string | null;
  /** Its hosts, the primary first. */
  domains: string[];
  primary: string | null;
  members: number;
  /** Coming soon, with what its page says; null while live or closed. */
  soon: ComingSoonDto | null;
}

/** What a coming-soon surface's page shows besides the business. */
export interface ComingSoonDto {
  message: string | null;
  /** `YYYY-MM-DD`. */
  opensOn: string | null;
}

export interface CustomerSurfacesReply {
  surfaces: CustomerSurfaceDto[];
  skins: { key: string; name: string }[];
  most: number;
  /** The skin the server's admin chose for every install of this app (absent from an older server). */
  everyInstall?: { key: string; version: string } | null;
  /** The skin key a surface on "Same as the install" wears in this shop; null for none (absent from an older server). */
  installSkin?: string | null;
}

/** What a save sends for one surface: everything but what the server works out. */
export interface CustomerSurfaceInput {
  id: string;
  name?: string | null;
  audience?: SurfaceAudience;
  open?: boolean;
  skin?: string | null;
  /** An object is coming soon; null is live (or closed, with `open: false`). */
  soon?: ComingSoonDto | null;
}

export interface SurfaceMemberDto {
  id: string;
  email: string;
  invitedAt: number;
}

export const customerSurfacesKey = (address: string) => ['surfaces', 'customer', address] as const;

export function customerSurfacesQuery(address: string) {
  return queryOptions({
    queryKey: customerSurfacesKey(address),
    queryFn: () => api.get<CustomerSurfacesReply>(`/api/v1/surfaces/${encodeURIComponent(address)}/customer-surfaces`),
  });
}

/** The install's customer surfaces, saved whole: one left out goes (surface one never does). */
export function saveCustomerSurfaces(address: string, surfaces: readonly CustomerSurfaceInput[]): Promise<CustomerSurfacesReply> {
  return api.put<CustomerSurfacesReply>(`/api/v1/surfaces/${encodeURIComponent(address)}/customer-surfaces`, { surfaces });
}

/** What a save sends for a surface as the server listed it. */
export function surfaceInput(surface: CustomerSurfaceDto): CustomerSurfaceInput {
  return {
    id: surface.id,
    ...(surface.name === null ? {} : { name: surface.name }),
    audience: surface.audience,
    open: surface.open,
    ...(surface.skin === undefined ? {} : { skin: surface.skin }),
    soon: surface.soon,
  };
}

/** A one-use address that opens a staff preview of a coming-soon surface on its own host. */
export function previewSurface(address: string, surface: string): Promise<{ url: string; expiresAt: number }> {
  return api.post<{ url: string; expiresAt: number }>(`/api/v1/surfaces/${encodeURIComponent(address)}/customer-surfaces/${surface}/preview`, {});
}

export const surfaceMembersKey = (address: string, surface: string) => ['surfaces', 'customer', address, 'members', surface] as const;

export function surfaceMembersQuery(address: string, surface: string) {
  return queryOptions({
    queryKey: surfaceMembersKey(address, surface),
    queryFn: () => api.get<{ members: SurfaceMemberDto[] }>(`/api/v1/surfaces/${encodeURIComponent(address)}/customer-surfaces/${surface}/members`),
  });
}

/** What became of an invitation's e-mail. */
export type InviteMail = 'sent' | 'held' | 'no-key' | 'no-sign-in' | 'no-address' | 'no-mail';

export function inviteSurfaceMember(address: string, surface: string, email: string): Promise<{ member: SurfaceMemberDto; created: boolean; mail: InviteMail }> {
  return api.post<{ member: SurfaceMemberDto; created: boolean; mail: InviteMail }>(`/api/v1/surfaces/${encodeURIComponent(address)}/customer-surfaces/${surface}/members`, { email });
}

export function removeSurfaceMember(address: string, surface: string, id: string): Promise<{ members: SurfaceMemberDto[] }> {
  return api.delete<{ members: SurfaceMemberDto[] }>(`/api/v1/surfaces/${encodeURIComponent(address)}/customer-surfaces/${surface}/members/${id}`);
}

/**
 * The domain map with one host moved to a surface (`''` is surface one) or
 * made its surface's primary: every other host of that surface loses the
 * mark, so mail links name one host.
 */
export function domainsWith(
  domains: Record<string, SurfaceDomainTarget>,
  host: string,
  change: { surface?: string; primary?: true },
): Record<string, SurfaceDomainTarget> {
  const target = domains[host];
  if (target === undefined || isPagesTarget(target)) return domains;
  const surface = change.surface ?? target.surface ?? '';
  const moved: SurfaceAppTarget = { appKey: target.appKey, side: target.side, ...(target.instance === undefined ? {} : { instance: target.instance }), ...(surface === '' || surface === 'main' ? {} : { surface }) };
  const sameSurface = (other: SurfaceAppTarget) => other.appKey === moved.appKey && other.side === moved.side && (other.instance ?? '') === (moved.instance ?? '') && (other.surface ?? 'main') === (moved.surface ?? 'main');
  const out: Record<string, SurfaceDomainTarget> = {};
  for (const [name, other] of Object.entries(domains)) {
    if (name === host) {
      // Moved to another surface it starts as no surface's primary; made primary, it is.
      out[name] = change.primary === true ? { ...moved, primary: true } : change.surface === undefined && target.primary === true ? { ...moved, primary: true } : moved;
      continue;
    }
    if (change.primary === true && !isPagesTarget(other) && other.primary === true && sameSurface(other)) {
      const { primary: _primary, ...rest } = other;
      void _primary;
      out[name] = rest;
      continue;
    }
    out[name] = other;
  }
  return out;
}
