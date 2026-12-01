// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Validation for the two surface maps an operator edits — hosts and
 * instances — shared by the instance-wide Surfaces screen and one app's own
 * settings page, so the two can never accept different things.
 */
import { connectionTenantConfig, surfaceInstanceSlug, type MetaDb } from '@adminium/meta';

import type { HostedSurface, SurfaceSide } from '../cli/surfaces-root.js';
import { normalizeHost } from '../security/csrf.js';
import { normalizePublicOrigin } from '../security/public-origin.js';
import { MAIN_SURFACE, addressOfMapping, customerSurfaceOf } from './customer-surfaces.js';
import { instancesOf, type DomainMapping, type SurfaceSettings } from './settings.js';

export interface DomainIssue {
  path: string;
  message: string;
  code: string;
}

/**
 * A mapped host is a hostname with an optional port — never a URL. Validated
 * by round-tripping through `new URL('http://' + host)`: whatever survives
 * with its host intact and nothing else attached is servable; everything else
 * (schemes, paths, credentials, spaces) is named back to the operator.
 */
export function hostIssueFor(host: string): string | null {
  if (host.includes('/') || host.includes('@') || host.includes('#') || host.includes('?')) {
    return 'must be a bare hostname (with an optional port), not a URL';
  }
  try {
    const url = new URL(`http://${host}`);
    if (normalizeHost(url.host) !== normalizeHost(host)) {
      return 'must be a bare hostname (with an optional port)';
    }
  } catch {
    return 'is not a valid hostname';
  }
  return null;
}

/**
 * Validate host → surface entries, normalising each host. `settings` names
 * the instances that exist; `requestHost` is the host Studio is reached on,
 * which must never be mapped away. Nor is the host of the public address
 * (`publicOriginHost`, from {@link publicOriginHostOf}): an app's side mapped
 * there answers every path but the reserved few with the app, so the
 * dashboard's own pages there, and the links its mail carries to them (a
 * record's `/p/…`), would open the app instead, and a customer side refuses
 * the sign-in page and the `/reset/…` an invitation or a reset links to.
 */
export function validateDomainEntries(
  entries: Readonly<Record<string, { appKey: string; side: SurfaceSide; instance?: string | undefined; surface?: string | undefined; primary?: true | undefined }>>,
  ctx: {
    requestHost: string;
    surfaces: readonly HostedSurface[];
    settings: SurfaceSettings;
    publicOriginHost?: string | null | undefined;
    /**
     * The app hosts stored now. One mapped to the public address's host
     * before that was refused (or before the address was set) is kept as it
     * is: refusing it would refuse every later save of the map. Only a new
     * mapping of that host, or one pointed somewhere else, is refused.
     */
    stored?: Readonly<Record<string, DomainMapping>> | undefined;
  },
): { normalized: Record<string, DomainMapping>; issues: DomainIssue[] } {
  const issues: DomainIssue[] = [];
  const normalized: Record<string, DomainMapping> = {};
  for (const [host, target] of Object.entries(entries)) {
    const hostIssue = hostIssueFor(host);
    if (hostIssue !== null) {
      issues.push({ path: host, message: `"${host}" ${hostIssue}.`, code: 'invalid_host' });
      continue;
    }
    const key = normalizeHost(host);
    if (key in normalized) {
      issues.push({
        path: host,
        message: `"${host}" duplicates another entry once normalized ("${key}").`,
        code: 'duplicate_host',
      });
      continue;
    }
    if (ctx.requestHost !== '' && key === ctx.requestHost) {
      issues.push({
        path: host,
        message: `"${host}" is the host you are using to reach Studio — mapping it would take this dashboard away from you.`,
        code: 'request_host',
      });
      continue;
    }
    const publicHost = publicOriginIssue(host, key, ctx.publicOriginHost);
    if (publicHost !== null && !sameStoredApp(ctx.stored, key, target)) {
      issues.push(publicHost);
      continue;
    }
    const exists = ctx.surfaces.some(
      (surface) => surface.appKey === target.appKey && surface.side === target.side,
    );
    if (!exists) {
      issues.push({
        path: host,
        message: `No ${target.side} surface is discovered for app "${target.appKey}".`,
        code: 'unknown_surface',
      });
      continue;
    }
    /*
     * An instance named here must EXIST. A host pointed at a slug nobody
     * declared would serve the app's own database while the operator
     * believes it is serving another business's — the one failure this
     * whole mapping exists to make impossible.
     */
    if (
      target.instance !== undefined &&
      !instancesOf(ctx.settings, target.appKey).some((i) => i.slug === target.instance)
    ) {
      issues.push({
        path: host,
        message: `"${target.appKey}" has no instance "${target.instance}".`,
        code: 'unknown_instance',
      });
      continue;
    }
    /*
     * A CUSTOMER SURFACE named here must be one the install has: a host
     * pointed at a surface nobody made would serve nothing, or another
     * surface's shop. A staff side has no surfaces.
     */
    const surfaceId = target.surface === undefined || target.surface === MAIN_SURFACE ? undefined : target.surface;
    if ((surfaceId !== undefined || target.primary === true) && target.side !== 'customer') {
      issues.push({ path: host, message: `"${host}" serves the staff side: only a customer side has surfaces and a primary domain.`, code: 'surface_on_staff' });
      continue;
    }
    if (surfaceId !== undefined && customerSurfaceOf(ctx.settings, addressOfMapping(ctx.settings, target), surfaceId) === null) {
      issues.push({ path: host, message: `"${target.appKey}" has no customer surface "${surfaceId}".`, code: 'unknown_customer_surface' });
      continue;
    }
    normalized[key] = {
      appKey: target.appKey,
      side: target.side,
      ...(target.instance === undefined ? {} : { instance: target.instance }),
      ...(surfaceId === undefined ? {} : { surface: surfaceId }),
      ...(target.primary === true ? { primary: true as const } : {}),
    };
  }
  // One primary domain per surface: its mail links name one host.
  const primaries = new Map<string, string>();
  for (const [host, target] of Object.entries(normalized)) {
    if (target.primary !== true) continue;
    const surfaceKey = `${target.appKey}|${target.instance ?? ''}|${target.surface ?? MAIN_SURFACE}`;
    const earlier = primaries.get(surfaceKey);
    if (earlier !== undefined) {
      issues.push({ path: host, message: `"${host}" and "${earlier}" are both marked primary for one surface: its mail links use one.`, code: 'two_primaries' });
      continue;
    }
    primaries.set(surfaceKey, host);
  }
  return { normalized, issues };
}

/**
 * The doors under `/x/`, each serving its pages one name below it
 * (`/x/forms/<form>`, `/x/chat/<add-on>`, `/x/pages/<page>`) and its own
 * calls beside or below them (`/x/forms/api/…`, `/x/chat/<add-on>/messages`,
 * `/x/pages/api/…`). A new door is added here, and its calls are never a
 * pages home from then on.
 */
export const X_DOORS: readonly string[] = ['forms', 'chat', 'pages'];

/**
 * A home page a pages host sends `/` to: a page address under `/x/`, in lower
 * case, never the pages' own files (`/x/assets/…`), their API (`/x/api/…`) or
 * the loader. Under a door ({@link X_DOORS}) only a page one name below it is
 * a home: not the door itself, not its `api`, nothing deeper (each door's
 * calls). Null when it is fine, else what is wrong.
 */
export function pagesHomeIssueFor(home: string): string | null {
  if (home.length > 200 || !/^\/x\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(home)) return 'must be a page address under /x/, such as /x/forms/newsletter';
  const [, , first = '', ...below] = home.split('/');
  const doorCall = X_DOORS.includes(first) && (below.length !== 1 || below[0] === 'api');
  if (first === 'assets' || first === 'api' || doorCall) return 'must be a page, not the pages’ own files or API';
  return null;
}

/**
 * The host (with its port, when not the default) of this server's public
 * address (`system.publicOrigin`), normalised as a mapped host is; null while
 * none is set or the stored value is not an origin.
 */
export function publicOriginHostOf(publicOrigin: string | null | undefined): string | null {
  if (publicOrigin === null || publicOrigin === undefined) return null;
  const origin = normalizePublicOrigin(publicOrigin);
  return origin === null ? null : normalizeHost(new URL(origin).host);
}

/** Whether `key` (normalised) is stored already, opening this same side of this same app and instance. */
function sameStoredApp(stored: Readonly<Record<string, DomainMapping>> | undefined, key: string, target: { appKey: string; side: SurfaceSide; instance?: string | undefined }): boolean {
  return Object.entries(stored ?? {}).some(
    ([mapped, held]) => normalizeHost(mapped) === key && held.appKey === target.appKey && held.side === target.side && (held.instance ?? null) === (target.instance ?? null),
  );
}

/**
 * The refusal of a host that is the public address's own (`key`, already
 * normalised), worded the same for an app's side and for the add-on pages;
 * null for any other host, and while no public address is set.
 */
function publicOriginIssue(host: string, key: string, publicOriginHost: string | null | undefined): DomainIssue | null {
  if (publicOriginHost === null || publicOriginHost === undefined || key !== publicOriginHost) return null;
  return {
    path: host,
    message: `"${host}" is the host of this server's public address — mapping it would take the dashboard away there, and with it the links in its mail. Map another host, or change Address in email links first.`,
    code: 'public_origin_host',
  };
}

/**
 * Validate host → add-on pages entries, normalising each host, against the
 * hosts the app entries of the same save already hold (`taken`, normalised):
 * a host is in one map or the other, never both. Two hosts are never given to
 * the pages: the one Studio is reached on (`requestHost`), and the host of the
 * public address (`publicOriginHost`, from {@link publicOriginHostOf}), which
 * the mail links and staff's own pages on it both need.
 */
export function validatePageHostEntries(
  entries: Readonly<Record<string, { home: string }>>,
  ctx: {
    requestHost: string;
    taken: ReadonlySet<string>;
    publicOriginHost?: string | null | undefined;
    /** The pages hosts stored now: one already mapped to the public address's host, with the same home, is kept. */
    stored?: Readonly<Record<string, { home: string }>> | undefined;
  },
): { normalized: Record<string, { home: string }>; issues: DomainIssue[] } {
  const issues: DomainIssue[] = [];
  const normalized: Record<string, { home: string }> = {};
  for (const [host, target] of Object.entries(entries)) {
    const hostIssue = hostIssueFor(host);
    if (hostIssue !== null) {
      issues.push({ path: host, message: `"${host}" ${hostIssue}.`, code: 'invalid_host' });
      continue;
    }
    const key = normalizeHost(host);
    if (key in normalized || ctx.taken.has(key)) {
      issues.push({ path: host, message: `"${host}" duplicates another entry once normalized ("${key}").`, code: 'duplicate_host' });
      continue;
    }
    if (ctx.requestHost !== '' && key === ctx.requestHost) {
      issues.push({ path: host, message: `"${host}" is the host you are using to reach Studio — mapping it would take this dashboard away from you.`, code: 'request_host' });
      continue;
    }
    const publicHost = publicOriginIssue(host, key, ctx.publicOriginHost);
    if (publicHost !== null && !Object.entries(ctx.stored ?? {}).some(([mapped, stored]) => normalizeHost(mapped) === key && stored.home === target.home)) {
      issues.push(publicHost);
      continue;
    }
    const homeIssue = pagesHomeIssueFor(target.home);
    if (homeIssue !== null) {
      issues.push({ path: host, message: `The home page of "${host}" ${homeIssue}.`, code: 'invalid_home' });
      continue;
    }
    normalized[key] = { home: target.home };
  }
  return { normalized, issues };
}

/** Validate one app's instance list: known app, valid unique slugs, real connections. */
export async function validateInstanceEntries(
  appKey: string,
  list: readonly { slug: string; connectionId: string }[],
  ctx: { surfaces: readonly HostedSurface[]; meta: MetaDb },
): Promise<{ rows: { slug: string; connectionId: string }[]; issues: DomainIssue[] }> {
  const issues: DomainIssue[] = [];
  const rows: { slug: string; connectionId: string }[] = [];
  if (!ctx.surfaces.some((s) => s.appKey === appKey)) {
    issues.push({
      path: appKey,
      message: `"${appKey}" is not a surface this instance serves.`,
      code: 'unknown_surface',
    });
    return { rows, issues };
  }
  const seen = new Set<string>();
  for (const entry of list) {
    const slug = surfaceInstanceSlug.safeParse(entry.slug);
    if (!slug.success) {
      issues.push({
        path: `${appKey}.${entry.slug}`,
        message: `"${entry.slug}" ${slug.error.issues[0]?.message ?? 'is not a valid slug'}.`,
        code: 'invalid_slug',
      });
      continue;
    }
    if (seen.has(slug.data)) {
      issues.push({
        path: `${appKey}.${entry.slug}`,
        message: `"${entry.slug}" is listed twice for this app.`,
        code: 'duplicate_slug',
      });
      continue;
    }
    // Validated here, not at read time: a mount pointed at a connection
    // that does not exist fails exactly like one pointed at nothing, and
    // the operator would debug the app instead of the setting.
    if ((await connectionTenantConfig(ctx.meta, entry.connectionId)) === null) {
      issues.push({
        path: `${appKey}.${entry.slug}`,
        message: `"${entry.slug}" points at a connection that does not exist.`,
        code: 'unknown_connection',
      });
      continue;
    }
    seen.add(slug.data);
    rows.push({ slug: slug.data, connectionId: entry.connectionId });
  }
  /*
   * AN INSTALL'S OWN ADDRESS is not the editor's. A later install of the app
   * owns the instance of its slug: it cannot be pointed at another database
   * or taken away here (it goes with the install). And no other instance may
   * point at a database that holds an install of the app: that database's
   * screens are its install's.
   */
  // key-wide: every install of the app, each checked by its own slug and database.
  const installs = await ctx.meta.db
    .selectFrom('adminium_manifests')
    .select(['instanceSlug', 'scopeKey'])
    .where('manifestKey', '=', appKey)
    .where('kind', '=', 'app')
    .execute();
  for (const install of installs.filter((one) => one.instanceSlug !== '')) {
    const listed = rows.find((row) => row.slug === install.instanceSlug);
    if (listed === undefined || listed.connectionId !== install.scopeKey) {
      issues.push({
        path: `${appKey}.${install.instanceSlug}`,
        message: `"${install.instanceSlug}" is the address of the app's install on another database. It changes with that install, not here.`,
        code: 'instance_owned',
      });
    }
  }
  for (const row of rows) {
    // The bare install's own database may carry instances, as it always could: they are that install's.
    const owner = installs.find((one) => one.scopeKey === row.connectionId && one.instanceSlug !== '');
    if (owner !== undefined && owner.instanceSlug !== row.slug) {
      issues.push({
        path: `${appKey}.${row.slug}`,
        message: `"${row.slug}" points at a database another install of the app is on, as "${owner.instanceSlug}". That database's screens are its install's.`,
        // The refusal `PUT /surfaces/:appKey/connection` gives for the same thing.
        code: 'INSTALL_OWNS_DATABASE',
      });
    }
  }
  return { rows, issues };
}
