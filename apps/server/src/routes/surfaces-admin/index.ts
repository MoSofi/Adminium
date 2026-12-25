// SPDX-License-Identifier: MIT
/**
 * Managing hosted app surfaces (server half): what this instance serves, where
 * each staff surface appears, and which hosts are attached to which surface,
 * or to the add-on pages a stranger sees (`/x/…`, with a home page `/` sends
 * a visitor to). The editor saves both kinds of host as one map; they are
 * stored apart (`surfaces.domains`, `surfaces.pageHosts`) so everything that
 * reads an app's hosts reads what it always did.
 *
 * Behind `system:settings:manage` — placement and domain attachment are
 * instance configuration, not key management (which stays with
 * `system:api-keys:manage` in `routes/public-admin`).
 *
 * ── WRITES INVALIDATE THE SHARED CACHE ─────────────────────────────────────
 * Host routing consults `surfaces.domains` on every request through the cache
 * decorated by `plugins/surfaces.ts`; `/bootstrap` reads placements through
 * the same instance. Writing here without invalidating THAT cache would make
 * a save appear broken for a TTL and invite a second click — the same lesson
 * `publicApi.enabled` already carries. Other server processes still converge
 * within the TTL; Studio's save toast says so.
 *
 * ── THE REQUEST-HOST GUARD IS BEST-EFFORT, AND SAYS SO ─────────────────────
 * Refusing to map the host the operator is talking to right now catches the
 * common foot-gun (mapping away the very dashboard you are using). It is not
 * the real protection — the dashboard keeps working on every unmapped host,
 * so any lockout is recoverable from another hostname of the same instance.
 */
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  connectionTenantConfig,
  COMING_SOON_MESSAGE_MOST,
  CUSTOMER_SURFACES_MOST,
  customerSurfaceId,
  isCalendarDay,
  MAIN_SURFACE,
  inIdOrder,
  manifestsRepo,
  publicKeysRepo,
  readJson,
  settingsRepo,
  surfaceMembersRepo,
  userPrefsRepo,
  type ComingSoonSetting,
  type CustomerSurfaceSetting,
  type MetaDb,
} from '@adminium/meta';

import { hashAddress, normaliseAddress } from '../../public-api/claim-code.js';
import type { InviteMail, SurfaceInviteInput } from '../../public-api/surface-invite.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import { skinBlockOf } from '../../skins/state.js';
import type { SkinClaim } from '../../skins/claim.js';
import '../../skins/drafts.js';
import { customerSurfaceOf, customerSurfacesOf, hostsOfSurface, primaryHostIn, slugOfAddress } from '../../surfaces/customer-surfaces.js';

import { audited } from '../../audit/coverage.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { splitInstallKey } from '../../installs/resolve.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { normalizeHost } from '../../security/csrf.js';
import { refuseUnlistedHosts } from '../../trial/operator-hosts.js';
import { resolveLabel } from '../../cli/surfaces-root.js';
import { labelEdits, packageScope } from '../../i18n/label-for.js';
import { hasAddressForm } from '../../security/linear-text.js';
import {
  pagesHomeIssueFor,
  publicOriginHostOf,
  validateDomainEntries,
  validateInstanceEntries,
  validatePageHostEntries,
  type DomainIssue,
} from '../../surfaces/validate.js';
import {
  appNameOf,
  appNameOverrideOf,
  instancesOf,
  staffConnectionOf,
  staffPlacementOf,
  type SurfaceSettings,
  NO_SURFACE_SETTINGS,
} from '../../surfaces/settings.js';
import {
  surfaceNameBody,
  surfaceNameReply,
  surfaceConnectionBody,
  surfaceInstancesBody,
  surfaceInstancesReply,
  surfaceConnectionReply,
  surfaceDomainsBody,
  surfaceDomainsReply,
  surfacePlacementBody,
  surfacePlacementParams,
  surfacePlacementReply,
  surfacesListReply,
  customerSurfacesBody,
  customerSurfacesReply,
  surfaceMemberBody,
  surfaceMemberIdParams,
  surfaceMemberParams,
  surfaceMemberReply,
  surfaceMembersReply,
  surfacePreviewBody,
  surfacePreviewReply,
  skinDraftBody,
  skinDraftReply,
  type SurfaceDomainTargetDto,
  type SurfaceSummaryDto,
} from './schema.js';

export interface SurfacesAdminRoutesDeps {
  meta: MetaDb;
  /** What an invited address is keyed by: the same keyed hash a customer's session carries. */
  addressSecret?: Buffer | undefined;
  /** Sends an invitation's e-mail (`public-api/surface-invite.ts`); absent, an invite sends nothing. */
  invite?: ((input: SurfaceInviteInput) => Promise<InviteMail>) | undefined;
  /** The live forms, by the add-on that holds them: the home picker of a pages host lists their addresses. */
  liveForms?: (() => Promise<readonly { addOn: string; slug: string }[]>) | undefined;
  /** The live landing pages, by the add-on that holds them: listed beside the forms. */
  livePages?: (() => Promise<readonly { addOn: string; slug: string }[]>) | undefined;
}

/** The domains editor's map: the app hosts, and the add-on pages hosts beside them. */
function editorMap(current: SurfaceSettings): Record<string, SurfaceDomainTargetDto> {
  return {
    ...current.domains,
    ...Object.fromEntries(Object.entries(current.pages ?? {}).map(([host, target]) => [host, { kind: 'pages' as const, home: target.home }])),
  };
}

export function surfacesAdminRoutes(deps: SurfacesAdminRoutesDeps): FastifyPluginAsyncZod {
  const settings = settingsRepo(deps.meta);
  const keys = publicKeysRepo(deps.meta);
  const members = surfaceMembersRepo(deps.meta);

  return async (app) => {
    const readSettings = async (): Promise<SurfaceSettings> =>
      (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;

    const installs = manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value });
    /**
     * A route's `:appKey`: the app's key (its copy with the plain addresses),
     * or `<key>~<slug>` for a later copy, which must be installed. Each copy's
     * placement, name and sides are its own, kept under its address.
     */
    const copyOf = async (param: string): Promise<{ key: string; address: string; later: boolean }> => {
      const { key, slug } = splitInstallKey(param);
      if (slug === undefined || slug === '') return { key, address: key, later: false };
      const install = await installs.findBySlug(key, slug);
      if (install === null || install.row.kind !== 'app') throw new NotFoundError(`No copy of ${key} has the address "${slug}".`, { appKey: param });
      return { key, address: param, later: true };
    };

    app.get(
      '/surfaces',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { response: { 200: surfacesListReply } },
      },
      async (request) => {
        const current = await readSettings();
        /*
         * The reader's own locale, for the app-supplied fallback name only.
         *
         * An app ships its label in all eight locales; Studio shows whichever
         * one this operator reads in, exactly as the sidebar does. The
         * OVERRIDE is never localized — one operator types one business name —
         * so this affects only what the field falls back to.
         */
        const userId = (request as unknown as { user?: { id?: string } }).user?.id ?? null;
        const locale =
          userId === null ? 'en' : (await userPrefsRepo(deps.meta).resolve(userId)).locale;
        const surfaces: SurfaceSummaryDto[] = [];
        for (const surface of app.surfaces) {
          const mapped = Object.entries(current.domains)
            .filter(
              ([, target]) => target.appKey === surface.appKey && target.side === surface.side,
            )
            .map(([host]) => host)
            .sort();
          const boundKey =
            surface.side === 'customer'
              ? await keys.newestLiveByApp(surface.appKey, 'customer').then((row) =>
                  row === null ? null : { id: row.id, name: row.name, prefix: row.prefix },
                )
              : null;
          // One row per copy of the app: the copy with the plain addresses first, under the key; each later one under its own.
          const copies = (await installs.listByKey(surface.appKey))
            .filter((one) => one.row.kind === 'app')
            .sort((a, b) => (a.row.instanceSlug === '' ? -1 : b.row.instanceSlug === '' ? 1 : a.row.instanceSlug.localeCompare(b.row.instanceSlug)));
          const rows = copies.length === 0 ? [{ address: surface.appKey, installId: null, later: null }] : copies.map((one) => ({ address: one.row.instanceSlug === '' ? surface.appKey : `${surface.appKey}~${one.row.instanceSlug}`, installId: one.row.id, later: one.row.instanceSlug === '' ? null : one.row.scopeKey }));
          for (const row of rows) {
            surfaces.push({
              appKey: surface.appKey,
              address: row.address,
              installId: row.installId,
              side: surface.side,
              prefix: row.later === null ? surface.prefix : `/apps/${row.address.replace('~', '/')}/${surface.side}`,
              navAvailable: surface.manifest !== null && surface.manifest.nav.length > 0,
              navItems: surface.manifest?.nav.length ?? 0,
              staffPlacement:
                surface.side === 'staff' ? staffPlacementOf(current, row.address) : null,
              // Staff only, for the same reason `boundKey` is customer only: the
              // customer side already carries its connection through its key.
              // A later copy reads the database it is installed on.
              connectionId:
                surface.side === 'staff' ? (row.later ?? staffConnectionOf(current, row.address)) : null,
              boundKey,
              nameOverride: appNameOverrideOf(current, row.address),
              appName: appNameOf(
                current,
                row.address,
                surface.manifest === null
                  ? null
                  : resolveLabel(surface.manifest.appLabels, locale, await labelEdits(deps.meta, packageScope('app', surface.appKey), surface.appKey, locale)),
              ),
              domains: mapped,
            });
          }
        }
        const instances: Record<string, { slug: string; connectionId: string }[]> = {};
        for (const surface of app.surfaces) {
          const list = instancesOf(current, surface.appKey);
          if (list.length > 0) instances[surface.appKey] = list;
        }
        // Each live form's and live landing page's address, once, in order: a stranger's page a host's `/` may send to.
        // A slug is the add-on's free text, so only an address the save would take is offered:
        // the same rule a saved home passes, which keeps the redirect to a plain `/x/` path.
        const liveForms = deps.liveForms === undefined ? [] : await deps.liveForms().catch(() => []);
        const livePages = deps.livePages === undefined ? [] : await deps.livePages().catch(() => []);
        const homes = [...liveForms.map((form) => `/x/forms/${form.slug}`), ...livePages.map((page) => `/x/pages/${page.slug}`)];
        const pageHomes = [...new Set(homes)].filter((home) => pagesHomeIssueFor(home) === null).sort();
        return { surfaces, domains: editorMap(current), instances, pageHomes };
      },
    );

    app.put(
      '/surfaces/:appKey/placement',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        config: { audit: audited('rbac') },
        schema: {
          params: surfacePlacementParams,
          body: surfacePlacementBody,
          response: { 200: surfacePlacementReply },
        },
      },
      async (request) => {
        const { appKey } = request.params;
        const { key, address } = await copyOf(appKey);
        const hasStaff = app.surfaces.some(
          (surface) => surface.appKey === key && surface.side === 'staff',
        );
        if (!hasStaff) {
          throw new NotFoundError('No staff surface is discovered for this app.', { appKey });
        }
        const current = await readSettings();
        const before = staffPlacementOf(current, address);
        const nextApps = {
          ...current.apps,
          [address]: { ...current.apps[address], staff: request.body.staff },
        };
        await settings.set('surfaces.apps', nextApps, {
          updatedBy: (request as unknown as { user?: { id?: string } }).user?.id ?? null,
        });
        app.surfaceSettings?.invalidate();
        await app.rbac.audit(request, {
          category: 'system',
          action: 'surfaces.placement',
          changes: {
            before: { appKey, staff: before },
            after: { appKey, staff: request.body.staff },
          },
        });
        return { appKey, staff: request.body.staff };
      },
    );

    /*
     * WHICH DATABASE a staff surface reads.
     *
     * The customer side answers this through its publishable key — key names a
     * scope, scope names a connection. The staff side has no key on purpose and
     * so had no answer at all, leaving the app to infer one from "the only
     * connection serving". That inference is correct until an instance has two
     * connections, and then it silently reads the wrong database and reports it
     * as a pile of absent tables.
     *
     * The binding is VALIDATED here rather than at read time: a surface pointed
     * at a connection that does not exist would fail identically to one pointed
     * at nothing, and the operator would be debugging the app instead of the
     * setting they just saved.
     */
    /*
     * WHAT THE OPERATOR CALLS THIS APP.
     *
     * Stored beside the placement rather than in the app's own bundle, because
     * the name belongs to the business running it and the bundle is not theirs
     * to rebuild. `null` clears the override and the app goes back to the name
     * its build carries — `appNameOf` is the one place that precedence lives.
     *
     * No staff-surface requirement, unlike `/placement` and `/connection`: a
     * customer-only app has a name too, and it is the name a mapped storefront
     * domain renders.
     */
    app.put(
      '/surfaces/:appKey/name',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        config: { audit: audited('rbac') },
        schema: {
          params: surfacePlacementParams,
          body: surfaceNameBody,
          response: { 200: surfaceNameReply },
        },
      },
      async (request) => {
        const { appKey } = request.params;
        const { key, address } = await copyOf(appKey);
        const known = app.surfaces.some((surface) => surface.appKey === key);
        if (!known) {
          throw new NotFoundError('No surface is discovered for this app.', { appKey });
        }
        const { name } = request.body;
        const current = await readSettings();
        const before = appNameOverrideOf(current, address);
        const nextApps = {
          ...current.apps,
          // Spread first: this must not disturb the placement, connection or
          // instances stored on the same record.
          [address]: { ...current.apps[address], ...(name === null ? {} : { name }) },
        };
        if (name === null) delete nextApps[address]?.name;
        await settings.set('surfaces.apps', nextApps, {
          updatedBy: (request as unknown as { user?: { id?: string } }).user?.id ?? null,
        });
        app.surfaceSettings?.invalidate();
        await app.rbac.audit(request, {
          category: 'system',
          action: 'surfaces.name',
          changes: { before: { appKey, name: before }, after: { appKey, name } },
        });
        return { appKey, name };
      },
    );

    app.put(
      '/surfaces/:appKey/connection',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        config: { audit: audited('rbac') },
        schema: {
          params: surfacePlacementParams,
          body: surfaceConnectionBody,
          response: { 200: surfaceConnectionReply },
        },
      },
      async (request) => {
        const { appKey } = request.params;
        const { key, later } = await copyOf(appKey);
        // A later copy reads the database it is installed on: that is the copy, not a setting.
        if (later) throw new ConflictError(`This copy of ${key} reads the database it is installed on. Install it on another database instead.`, 'CONFLICT', { reason: 'INSTALL_OWNS_DATABASE', appKey });
        const hasStaff = app.surfaces.some(
          (surface) => surface.appKey === appKey && surface.side === 'staff',
        );
        if (!hasStaff) {
          throw new NotFoundError('No staff surface is discovered for this app.', { appKey });
        }
        const { connectionId } = request.body;
        if (connectionId !== null) {
          // Reads two non-secret columns and needs no DSN crypto — the same
          // reason `connectionTenantConfig` exists at all.
          const found = await connectionTenantConfig(deps.meta, connectionId);
          if (found === null) {
            throw new ValidationFailedError('No such connection.', {
              in: 'body',
              issues: [
                { path: 'connectionId', message: 'no connection has this id', code: 'not_found' },
              ],
            });
          }
          // A database with a copy of its own: that copy reads it, under its own grant. Pointing this one there would serve that data under this one's.
          const owner = (await installs.listByKey(key)).find((one) => one.row.kind === 'app' && one.row.instanceSlug !== '' && one.row.connectionId === connectionId);
          if (owner !== undefined) {
            throw new ConflictError(`That database has its own copy of ${key}. Open that copy instead.`, 'CONFLICT', { reason: 'INSTALL_OWNS_DATABASE', appKey, connectionId, address: `${key}~${owner.row.instanceSlug}` });
          }
        }
        const current = await readSettings();
        const before = staffConnectionOf(current, appKey);
        const nextApps = {
          ...current.apps,
          // Spread first: this must not disturb the placement stored beside it.
          [appKey]: { ...current.apps[appKey], ...(connectionId === null ? {} : { connectionId }) },
        };
        if (connectionId === null) delete nextApps[appKey]?.connectionId;
        await settings.set('surfaces.apps', nextApps, {
          updatedBy: (request as unknown as { user?: { id?: string } }).user?.id ?? null,
        });
        app.surfaceSettings?.invalidate();
        await app.rbac.audit(request, {
          category: 'system',
          action: 'surfaces.connection',
          changes: { before: { appKey, connectionId: before }, after: { appKey, connectionId } },
        });
        return { appKey, connectionId };
      },
    );

    /*
     * THE SAME APP OVER SEVERAL DATABASES — the shape the dashboard's own
     * generated pages have always had, where a page carries a connection and
     * two connections simply make two sets.
     *
     * Every entry is validated before ANY is stored: a half-applied map would
     * leave an operator looking at a screen that disagrees with the URLs their
     * instance is served on, with no way to tell which half won.
     */
    app.put(
      '/surfaces/instances',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        config: { audit: audited('rbac') },
        schema: { body: surfaceInstancesBody, response: { 200: surfaceInstancesReply } },
      },
      async (request) => {
        const issues: DomainIssue[] = [];
        const normalized: Record<string, { slug: string; connectionId: string }[]> = {};
        for (const [appKey, list] of Object.entries(request.body.instances)) {
          const checked = await validateInstanceEntries(appKey, list, { surfaces: app.surfaces, meta: deps.meta });
          issues.push(...checked.issues);
          if (checked.rows.length > 0) normalized[appKey] = checked.rows;
        }

        if (issues.length > 0) {
          throw new ValidationFailedError('The instance list did not validate.', { issues });
        }

        const current = await readSettings();
        const before: Record<string, { slug: string; connectionId: string }[]> = {};
        const nextApps: typeof current.apps = {};
        for (const [appKey, entry] of Object.entries(current.apps)) {
          const existing = instancesOf(current, appKey);
          if (existing.length > 0) before[appKey] = existing;
          // Placement and the root binding are NOT this screen's to touch.
          const { instances: _dropped, ...rest } = entry;
          nextApps[appKey] = rest;
        }
        for (const [appKey, rows] of Object.entries(normalized)) {
          nextApps[appKey] = { ...nextApps[appKey], instances: rows };
        }

        await settings.set('surfaces.apps', nextApps, {
          updatedBy: (request as unknown as { user?: { id?: string } }).user?.id ?? null,
        });
        app.surfaceSettings?.invalidate();
        await app.rbac.audit(request, {
          category: 'system',
          action: 'surfaces.instances',
          changes: { before, after: normalized },
        });
        return { instances: normalized };
      },
    );

    app.put(
      '/surfaces/domains',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        config: { audit: audited('rbac') },
        schema: { body: surfaceDomainsBody, response: { 200: surfaceDomainsReply } },
      },
      async (request) => {
        // Read once, up front: an instance named by a host is validated against
        // the instances that actually exist.
        const declared = await readSettings();
        // One map on the wire, two in the store: the app hosts, and the hosts of the add-on pages.
        const appEntries: Record<string, { appKey: string; side: 'staff' | 'customer'; instance?: string | undefined }> = {};
        const pageEntries: Record<string, { home: string }> = {};
        for (const [host, target] of Object.entries(request.body.domains)) {
          if ('kind' in target) pageEntries[host] = { home: target.home };
          else appEntries[host] = target;
        }
        // Where the operator decides the addresses, only the domains it listed (`trial/operator-hosts.ts`).
        refuseUnlistedHosts(app, Object.keys(request.body.domains));
        const requestHost = normalizeHost(request.host);
        // The public address's host stays the dashboard's, for an app's side and the pages alike: the mail links, the pay page and staff's pages need it.
        const publicOriginHost = publicOriginHostOf(await settings.get('system.publicOrigin'));
        // A host mapped there before is kept as it is: only a new mapping of it is refused.
        const [storedDomains, storedPages] = await Promise.all([settings.get('surfaces.domains'), settings.get('surfaces.pageHosts')]);
        const apps = validateDomainEntries(appEntries, { requestHost, surfaces: app.surfaces, settings: declared, publicOriginHost, stored: storedDomains });
        const pages = validatePageHostEntries(pageEntries, { requestHost, taken: new Set(Object.keys(apps.normalized)), publicOriginHost, stored: storedPages });
        const issues = [...apps.issues, ...pages.issues];

        if (issues.length > 0) {
          throw new ValidationFailedError('The domain map did not validate.', { issues });
        }

        const current = await readSettings();
        const updatedBy = (request as unknown as { user?: { id?: string } }).user?.id ?? null;
        await settings.set('surfaces.domains', apps.normalized, { updatedBy });
        await settings.set('surfaces.pageHosts', pages.normalized, { updatedBy });
        app.surfaceSettings?.invalidate();
        const after = editorMap({ ...current, domains: apps.normalized, pages: pages.normalized });
        await app.rbac.audit(request, {
          category: 'system',
          action: 'surfaces.domains',
          changes: { before: { domains: editorMap(current) }, after: { domains: after } },
        });
        return { domains: after };
      },
    );

    /* ------------------------------------------------- customer surfaces */

    /** A copy's install id, or a 404 when the copy is not installed: surfaces are an install's. */
    const installOfCopy = async (param: string): Promise<{ key: string; address: string; installId: string; slug: string }> => {
      const copy = await copyOf(param);
      const current = await readSettings();
      const known = current.installs?.[copy.address];
      const row = known !== undefined ? null : await deps.meta.db.selectFrom('adminium_manifests').select(['id']).where('manifestKey', '=', copy.key).where('kind', '=', 'app').where('instanceSlug', '=', slugOfAddress(copy.address)).executeTakeFirst();
      const installId = known?.id ?? row?.id;
      if (installId === undefined) throw new NotFoundError(`${copy.key} is not installed, so it has no customer surfaces.`, { appKey: param });
      return { ...copy, installId, slug: slugOfAddress(copy.address) };
    };

    /** The skin packages attached to one install, first attached first: what a surface may wear. */
    const skinsOf = async (appKey: string, installId: string): Promise<{ key: string; name: string }[]> => {
      // Ids sorted, rows fetched after: a sort carrying the manifests fails on MySQL (`inIdOrder`).
      const order = (
        await deps.meta.db
          .selectFrom('adminium_manifest_attachments as a')
          .innerJoin('adminium_manifests as m', 'm.id', 'a.manifestId')
          .select('m.id')
          .where('a.attachedTo', '=', appKey)
          .where('a.hostInstall', '=', installId)
          .where('m.kind', '=', 'add-on')
          .orderBy('a.createdAt', 'asc')
          .orderBy('m.manifestKey', 'asc')
          .execute()
      ).map((row) => row.id);
      const rows = order.length === 0 ? [] : inIdOrder(order, await deps.meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey as key', 'manifest']).where('id', 'in', order).execute());
      return rows.flatMap((row) => {
        const document = readJson<{ name?: unknown } | null>(row.manifest);
        if (skinBlockOf(document) === null) return [];
        return [{ key: row.key, name: typeof document?.name === 'string' && document.name !== '' ? document.name : row.key }];
      });
    };

    const surfacesReply = async (copy: { key: string; address: string; installId: string; slug: string }, current: SurfaceSettings) => {
      const counts = await members.counts(copy.installId);
      const skins = await skinsOf(copy.key, copy.installId);
      const choices = await settings.get('skins.installChoice');
      return {
        surfaces: customerSurfacesOf(current, copy.address).map((surface) => ({
          id: surface.id,
          name: surface.name,
          audience: surface.audience,
          open: surface.open,
          ...(surface.skin === undefined ? {} : { skin: surface.skin }),
          domains: hostsOfSurface(current.domains, copy.key, copy.slug, surface.id),
          primary: primaryHostIn(current.domains, copy.key, copy.slug, surface.id) ?? null,
          members: counts[surface.id] ?? 0,
          soon: surface.soon,
        })),
        skins,
        // What "Same as the install" wears here: the shop's own choice while it is attached, else the first attached.
        installSkin: (() => {
          const choice = choices[copy.installId];
          return (choice !== undefined && skins.some((skin) => skin.key === choice) ? choice : skins[0]?.key) ?? null;
        })(),
        most: CUSTOMER_SURFACES_MOST,
        // The server's every-install switch: worn on each surface above with no pick of its own.
        everyInstall: (await settings.get('skins.everyInstall'))[copy.key] ?? null,
      };
    };

    app.get(
      '/surfaces/:appKey/customer-surfaces',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { params: surfacePlacementParams, response: { 200: customerSurfacesReply } },
      },
      async (request) => surfacesReply(await installOfCopy(request.params.appKey), await readSettings()),
    );

    /*
     * The install's customer surfaces, saved whole. Surface one (`main`) is
     * always there and cannot go; a surface that still has a domain cannot go
     * either (its hosts would serve nothing), and its group goes with it.
     */
    app.put(
      '/surfaces/:appKey/customer-surfaces',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        config: { audit: audited('rbac') },
        schema: { params: surfacePlacementParams, body: customerSurfacesBody, response: { 200: customerSurfacesReply } },
      },
      async (request) => {
        const copy = await installOfCopy(request.params.appKey);
        const before = await readSettings();
        const issues: DomainIssue[] = [];
        const seen = new Set<string>();
        const skins = new Set((await skinsOf(copy.key, copy.installId)).map((skin) => skin.key));
        const next: CustomerSurfaceSetting[] = [];
        /*
         * COMING SOON, per surface (`surfaces/coming-soon.ts`): `soon` an object
         * is coming soon, null is live, absent keeps what is stored, so a
         * caller that never heard of it opens nothing by saving. Closed and
         * coming soon are one or the other.
         */
        const storedSoon = await settings.get('surfaces.comingSoon');
        const soonBefore = storedSoon[copy.address] ?? {};
        const soonNext: Record<string, ComingSoonSetting> = {};
        for (const entry of request.body.surfaces) {
          const id = customerSurfaceId.safeParse(entry.id);
          if (!id.success) {
            issues.push({ path: entry.id, message: `"${entry.id}" must start with a letter, then lowercase letters, digits and single hyphens.`, code: 'invalid_surface_id' });
            continue;
          }
          if (seen.has(entry.id)) {
            issues.push({ path: entry.id, message: `"${entry.id}" is listed twice.`, code: 'duplicate_surface' });
            continue;
          }
          seen.add(entry.id);
          const name = entry.name?.trim() ?? '';
          if (name === '' && entry.id !== MAIN_SURFACE) {
            issues.push({ path: entry.id, message: `"${entry.id}" needs a name.`, code: 'surface_name_required' });
            continue;
          }
          if (entry.skin !== undefined && entry.skin !== null && !skins.has(entry.skin)) {
            issues.push({ path: entry.id, message: `"${entry.skin}" is not a skin package attached to this install.`, code: 'unknown_skin' });
            continue;
          }
          if (entry.soon !== undefined && entry.soon !== null) {
            if (entry.open === false) {
              issues.push({ path: entry.id, message: `"${entry.id}" cannot be closed and coming soon at once.`, code: 'soon_and_closed' });
              continue;
            }
            const message = entry.soon.message?.trim() ?? '';
            const opensOn = entry.soon.opensOn ?? '';
            if ([...message].length > COMING_SOON_MESSAGE_MOST) {
              issues.push({ path: entry.id, message: `The message of "${entry.id}" is longer than ${String(COMING_SOON_MESSAGE_MOST)} characters.`, code: 'soon_message_too_long' });
              continue;
            }
            if (opensOn !== '' && !isCalendarDay(opensOn)) {
              issues.push({ path: entry.id, message: `"${opensOn}" is not a day (YYYY-MM-DD).`, code: 'soon_day_invalid' });
              continue;
            }
            soonNext[entry.id] = { ...(message === '' ? {} : { message }), ...(opensOn === '' ? {} : { opensOn }) };
          } else if (entry.soon === undefined && entry.open !== false && soonBefore[entry.id] !== undefined) {
            soonNext[entry.id] = soonBefore[entry.id]!;
          }
          const audience = entry.audience ?? 'open';
          const stored: CustomerSurfaceSetting = {
            id: entry.id,
            ...(name === '' ? {} : { name }),
            ...(audience === 'open' ? {} : { audience }),
            ...(entry.open === false ? { off: true as const } : {}),
            ...(entry.skin === undefined ? {} : { skin: entry.skin }),
          };
          // Surface one as it always was is not written down at all.
          if (entry.id === MAIN_SURFACE && Object.keys(stored).length === 1) continue;
          next.push(stored);
        }
        if (!seen.has(MAIN_SURFACE)) issues.push({ path: MAIN_SURFACE, message: 'Surface one ("main") cannot be removed.', code: 'main_surface_required' });
        if (seen.size > CUSTOMER_SURFACES_MOST) issues.push({ path: '', message: `An install has at most ${String(CUSTOMER_SURFACES_MOST)} customer surfaces.`, code: 'too_many_surfaces' });
        const removed = customerSurfacesOf(before, copy.address).filter((surface) => !seen.has(surface.id)).map((surface) => surface.id);
        for (const id of removed) {
          const hosts = hostsOfSurface(before.domains, copy.key, copy.slug, id);
          if (hosts.length > 0) issues.push({ path: id, message: `"${id}" still serves ${hosts.join(', ')}: move or remove those domains first.`, code: 'SURFACE_IN_USE' });
        }
        if (issues.length > 0) throw new ValidationFailedError('The customer surfaces did not validate.', { issues });

        const updatedBy = (request as unknown as { user?: { id?: string } }).user?.id ?? null;
        const apps = await settings.get('surfaces.apps');
        const own = { ...(apps[copy.address] ?? {}) };
        if (next.length === 0) delete own.customerSurfaces;
        else own.customerSurfaces = next;
        const nextApps = { ...apps };
        if (Object.keys(own).length === 0) delete nextApps[copy.address];
        else nextApps[copy.address] = own;
        await settings.set('surfaces.apps', nextApps, { updatedBy });
        // Coming soon is a key of its own (an older server never reads it): written only when it changed.
        if (JSON.stringify(soonNext) !== JSON.stringify(soonBefore)) {
          const nextSoon = { ...storedSoon };
          if (Object.keys(soonNext).length === 0) delete nextSoon[copy.address];
          else nextSoon[copy.address] = soonNext;
          await settings.set('surfaces.comingSoon', nextSoon, { updatedBy });
        }
        // A surface that goes takes its group with it.
        for (const id of removed) await members.removeSurface(copy.installId, id);
        app.surfaceSettings?.invalidate();
        const after = await readSettings();
        await app.rbac.audit(request, {
          category: 'system',
          action: 'surfaces.customer',
          changes: {
            before: { appKey: copy.address, surfaces: apps[copy.address]?.customerSurfaces ?? [], comingSoon: soonBefore },
            after: { appKey: copy.address, surfaces: next, comingSoon: soonNext },
          },
        });
        return surfacesReply(copy, after);
      },
    );

    /*
     * A STAFF PREVIEW of a coming-soon surface (`surfaces/coming-soon.ts`):
     * a one-use address on the surface's own host (its primary; surface one
     * with no domain: this host's mount of it) that sets the preview's cookie
     * there. Only for a person signed in here who holds the app's staff grant
     * (not every staff account); an API key has no session to hang a preview on.
     */
    app.post(
      '/surfaces/:appKey/customer-surfaces/:surface/preview',
      {
        preHandler: app.requireAuth,
        config: { audit: audited('rbac') },
        schema: { params: surfaceMemberParams, body: surfacePreviewBody, response: { 200: surfacePreviewReply } },
      },
      async (request) => {
        const copy = await installOfCopy(request.params.appKey);
        const current = await readSettings();
        const surface = customerSurfaceOf(current, copy.address, request.params.surface);
        if (surface === null) throw new NotFoundError(`${copy.key} has no customer surface "${request.params.surface}".`, { appKey: request.params.appKey, surface: request.params.surface });
        const { user, session } = request;
        if (user === null || session === null || !(await request.can(`app:${copy.address}:staff`))) {
          throw new ForbiddenError('Only someone signed in who may open this app’s staff screens can preview its site.', 'FORBIDDEN', { reason: 'NO_STAFF_ACCESS', appKey: copy.address });
        }
        const asked = request.body?.skin;
        let skin: SkinClaim | undefined;
        if (asked !== undefined && 'pkg' in asked) {
          // A package this server holds, written for this app: "Preview on my shop" before it goes live.
          const at = asked.pkg.lastIndexOf('@');
          const [key, version] = [asked.pkg.slice(0, at), asked.pkg.slice(at + 1)];
          // key-wide: the package's document, which is every copy's (one version of a package runs on a server).
          const row = await deps.meta.db.selectFrom('adminium_manifests').select(['manifest']).where('manifestKey', '=', key).where('version', '=', version).where('kind', '=', 'add-on').executeTakeFirst();
          const block = row === undefined ? null : skinBlockOf(readJson<unknown>(row.manifest));
          if (block === null || block.of.app !== copy.key) throw new NotFoundError(`No skin package ${asked.pkg} for ${copy.key} is on this server.`, { skin: asked.pkg });
          skin = { kind: 'pkg', key, version };
        } else if (asked !== undefined) {
          // A draft is previewed by the person who staged it, on the address it was staged for.
          const owner = app.skinDrafts.ownerOf(asked.draft);
          if (owner === null || owner.sessionId !== session.id || owner.address !== copy.address) throw new NotFoundError('That draft is gone: stage it again.', { draft: asked.draft });
          skin = { kind: 'draft', id: asked.draft };
        }
        // A live surface is previewed only to try a skin on it; anything else is open to anyone already.
        if (surface.soon === null && skin === undefined) throw new AppError(409, 'SURFACE_NOT_COMING_SOON', 'This surface is not coming soon: open it as any visitor would.', { surface: surface.id });
        const host = primaryHostIn(current.domains, copy.key, copy.slug, surface.id) ?? (surface.id === MAIN_SURFACE ? request.host : undefined);
        if (host === undefined || host === '') throw new AppError(409, 'SURFACE_HAS_NO_ADDRESS', 'This surface has no domain yet: map one to it first.', { surface: surface.id });
        const { ticket, expiresAt } = app.comingSoon.issueTicket({ sessionId: session.id, userId: user.id, address: copy.address, surfaceId: surface.id, host, ...(skin === undefined ? {} : { skin }) });
        await app.rbac.audit(request, { category: 'system', action: 'surfaces.preview', changes: { after: { appKey: copy.address, surface: surface.id, host, ...(skin === undefined ? {} : { skin: skin.kind === 'pkg' ? `${skin.key}@${skin.version}` : 'draft' }) } } });
        const mount = `/apps/${copy.key}/${copy.slug === '' ? '' : `${copy.slug}/`}customer/_preview/`;
        return { url: `${request.protocol}://${host}${mount}${ticket}`, expiresAt };
      },
    );

    /*
     * A SKIN DRAFT FOR A PREVIEW: the Designer's skin, not yet packed, staged
     * in this server's memory (`skins/drafts.ts`) for the person's own
     * preview of one surface. One per session and address; staging again
     * replaces it. Needs the Designer and the app's staff screens.
     */
    app.put(
      '/surfaces/:appKey/customer-surfaces/:surface/skin-draft',
      {
        preHandler: app.rbac.require(PERMISSIONS.designerUse),
        bodyLimit: 30 * 1024 * 1024,
        config: { audit: audited('rbac') },
        schema: { params: surfaceMemberParams, body: skinDraftBody, response: { 200: skinDraftReply } },
      },
      async (request) => {
        const copy = await surfaceOfCopy(request.params.appKey, request.params.surface);
        const { session } = request;
        if (session === null || !(await request.can(`app:${copy.address}:staff`))) {
          throw new ForbiddenError('Only someone who may open this app’s staff screens can stage a skin for its site.', 'FORBIDDEN', { reason: 'NO_STAFF_ACCESS', appKey: copy.address });
        }
        const files = new Map<string, Buffer>();
        for (const [path, base64] of Object.entries(request.body.files)) files.set(path, Buffer.from(base64, 'base64'));
        let draft;
        try {
          draft = app.skinDrafts.stage({ appKey: copy.key, sessionId: session.id, address: copy.address, files });
        } catch (error) {
          throw new ValidationFailedError(error instanceof Error ? error.message : String(error), { reason: 'SKIN_DRAFT_REFUSED' });
        }
        await app.rbac.audit(request, { category: 'system', action: 'surfaces.skin-draft', changes: { after: { appKey: copy.address, surface: request.params.surface, bytes: draft.bytes } } });
        return { draftId: draft.id, bytes: draft.bytes };
      },
    );

    /*
     * A SURFACE'S GROUP: the addresses invited to it. The public API reads it
     * on every request of a surface open to a group, so taking someone off
     * shuts the surface to them on their very next request.
     */
    const surfaceOfCopy = async (param: string, surfaceId: string) => {
      const copy = await installOfCopy(param);
      if (customerSurfaceOf(await readSettings(), copy.address, surfaceId) === null) throw new NotFoundError(`${copy.key} has no customer surface "${surfaceId}".`, { appKey: param, surface: surfaceId });
      return copy;
    };
    const memberDto = (member: { id: string; email: string; invitedAt: number }) => ({ id: member.id, email: member.email, invitedAt: member.invitedAt });

    app.get(
      '/surfaces/:appKey/customer-surfaces/:surface/members',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { params: surfaceMemberParams, response: { 200: surfaceMembersReply } },
      },
      async (request) => {
        const copy = await surfaceOfCopy(request.params.appKey, request.params.surface);
        return { members: (await members.list(copy.installId, request.params.surface)).map(memberDto) };
      },
    );

    app.post(
      '/surfaces/:appKey/customer-surfaces/:surface/members',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        config: { audit: audited('rbac') },
        schema: { params: surfaceMemberParams, body: surfaceMemberBody, response: { 200: surfaceMemberReply } },
      },
      async (request) => {
        const copy = await surfaceOfCopy(request.params.appKey, request.params.surface);
        if (deps.addressSecret === undefined) throw new AppError(503, 'SURFACE_INVITES_UNAVAILABLE', 'Invitations are not available on this server.');
        const email = normaliseAddress(request.body.email);
        if (email.length > 254 || !hasAddressForm(email)) {
          throw new ValidationFailedError('That is not an e-mail address.', { issues: [{ path: 'email', message: 'Type an e-mail address.', code: 'invalid_email' }] });
        }
        const invitedBy = (request as unknown as { user?: { id?: string } }).user?.id ?? null;
        const made = await members.add({ installId: copy.installId, surface: request.params.surface, addressHash: hashAddress(deps.addressSecret, email), email, invitedBy });
        if (made.created) {
          await app.rbac.audit(request, { category: 'system', action: 'surfaces.member.invited', changes: { after: { appKey: copy.address, surface: request.params.surface, member: made.member.id } } });
        }
        // The invitation, in the inviter's language, to the surface's own domain: sent again when the address was on the list already.
        const surface = customerSurfaceOf(await readSettings(), copy.address, request.params.surface);
        const mail =
          deps.invite === undefined || surface === null
            ? 'no-mail'
            : await deps.invite({
                appKey: copy.key,
                installId: copy.installId,
                slug: copy.slug,
                surface: { id: surface.id, name: surface.name ?? appNameOf(await readSettings(), copy.address, null) },
                email,
                locale: await recipientLocale(deps.meta, invitedBy),
              });
        return { member: memberDto(made.member), created: made.created, mail };
      },
    );

    app.delete(
      '/surfaces/:appKey/customer-surfaces/:surface/members/:id',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        config: { audit: audited('rbac') },
        schema: { params: surfaceMemberIdParams, response: { 200: surfaceMembersReply } },
      },
      async (request) => {
        const copy = await surfaceOfCopy(request.params.appKey, request.params.surface);
        const gone = await members.remove(copy.installId, request.params.surface, request.params.id);
        if (gone === null) throw new NotFoundError('That address is not on this surface’s list.', { id: request.params.id });
        await app.rbac.audit(request, { category: 'system', action: 'surfaces.member.removed', changes: { before: { appKey: copy.address, surface: request.params.surface, member: gone.id } } });
        return { members: (await members.list(copy.installId, request.params.surface)).map(memberDto) };
      },
    );
  };
}
