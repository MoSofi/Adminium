// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The owner's own copy of an installed app (`apps/forks.ts`), through three
 * routes that pick their install the way every app route does (the
 * `X-Adminium-Install` header or `?connectionId=`):
 *
 *  - `GET /apps/:key/fork` — what is offered and why not, the record, and
 *    what the publisher released since (the catalogue's lines, read-only).
 *  - `POST /apps/:key/fork` `{ kind, confirm }` — make the copy: `app`
 *    detaches the whole app in place, `customer` makes its customer screens
 *    the owner's. `confirm` is the app's name, typed.
 *  - `POST /apps/:key/fork/customer-build` — the owner's build of those
 *    screens, a raw `application/octet-stream` tarball, served from then on.
 *
 * Refused, nothing written, in this order: the operator's own-builds switch
 * (off in trial mode and on the hosted profile: 403 `OFF_BY_OPERATOR`);
 * anyone but a Super Admin; a key installed on more than one database; an
 * app that is already the owner's (a folder app, a self-made one); an
 * install part way through an install or an update; a copy already made;
 * and a name typed wrong. Each copy, and each build, is written to the audit
 * log with who, when and which version, and so to the app's Activity.
 */
import { appUpdatesRepo, auditRepo, userPrefsRepo, type AppFork, type InstalledManifest, type MetaDb } from '@adminium/meta';
import { LOCAL_PUBLISHER_ID, compareSemver } from '@adminium/manifest';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { AddOnArchiveError } from '../../add-ons/archive.js';
import { pickLocalized } from '../../add-ons/catalog.js';
import type { AppFiles } from '../../apps/app-files.js';
import { appCatalogSchema, isCurrentAppCatalogFormat, type AppCatalogEntry } from '../../apps/catalog.js';
import { FORK_BUILD_LIMITS, ForkBuildRefused, forkOf, readCustomerBuild, type ForkBuilds, type ForkKind } from '../../apps/forks.js';
import { FOLDER_SOURCE } from '../../apps/install-service.js';
import { surfacesOfInstalled, type InstalledApps } from '../../apps/installed.js';
import type { AppStore } from '../../apps/store.js';
import { audited } from '../../audit/coverage.js';
import { AppError, ConflictError, ForbiddenError, ValidationFailedError } from '../../errors.js';
import { installReachOf } from '../../installs/reach.js';
import { installsOf, requireInstall, selectorOf } from '../../installs/resolve.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { ownCodeAllows, refuseOwnCode, refuseOwnCodeHook } from '../../trial/own-code.js';

export interface AppForkRoutesDeps {
  meta: MetaDb;
  /** The app store: the running package, its other versions, and the cached catalogue. */
  store: AppStore;
  /** Where each app's files are: the store, or a project folder. */
  files: AppFiles;
  builds: ForkBuilds;
  /** The served list, refreshed once a build serves. */
  installed: InstalledApps;
  /** Forget the cached surface settings, so an open shop is served the build at once. */
  surfacesChanged?: (() => void) | undefined;
}

const appKey = z.string().regex(/^[a-z][a-z0-9-]{1,79}$/, 'an app key is lowercase letters, digits and hyphens');
export const forkParams = z.object({ key: appKey });
export const forkBody = z.object({ kind: z.enum(['app', 'customer']), confirm: z.string().max(200) }).strict();

/** Why a copy is not offered. `OFF_BY_OPERATOR`: trial, hosted, or the operator's own-builds switch. */
export const FORK_REFUSALS = ['OFF_BY_OPERATOR', 'FORK_SUPER_ADMIN', 'FORK_SEVERAL_INSTALLS', 'FORK_OWN_APP', 'FORK_NO_CUSTOMER_SIDE', 'FORK_UNFINISHED', 'ALREADY_FORKED'] as const;
export type ForkRefusal = (typeof FORK_REFUSALS)[number];

const offer = z.object({ allowed: z.boolean(), reason: z.enum(FORK_REFUSALS).optional() });
const mark = z.object({ at: z.number(), byLabel: z.string(), version: z.string() });
export const forkStateReply = z.object({
  key: appKey,
  /** The words to type: the app's name. */
  name: z.string(),
  /** The version this install runs. */
  version: z.string(),
  offer: z.object({ app: offer, customer: offer }),
  app: mark.nullable(),
  customer: mark
    .extend({
      build: z
        .object({
          at: z.number(),
          byLabel: z.string(),
          bytes: z.number(),
          files: z.number(),
          integrity: z.string(),
          /** False when the build's files are not on this server: the app's own customer screens serve. */
          served: z.boolean(),
        })
        .nullable(),
    })
    .nullable(),
  /** The publisher's releases since the copy was made, newest first; empty while the app follows them. */
  changes: z.array(z.object({ version: z.string(), line: z.string().nullable(), security: z.boolean() })),
  /** Where the app's source is, when the catalogue says. */
  repo: z.string().nullable(),
});
export type ForkStateReply = z.infer<typeof forkStateReply>;

/** The sentence for each refusal; `app` is the app's name. */
function refusalError(reason: Exclude<ForkRefusal, 'OFF_BY_OPERATOR'>, app: string, kind: ForkKind, installs: number): AppError {
  switch (reason) {
    case 'FORK_SUPER_ADMIN':
      return new ForbiddenError(`Only a Super Admin can make an own copy of ${app}.`, 'FORBIDDEN', { reason });
    case 'FORK_SEVERAL_INSTALLS':
      return new ConflictError(`${app} is installed on ${String(installs)} databases. An own copy runs on one: remove the others first.`, 'CONFLICT', { reason, installs });
    case 'FORK_OWN_APP':
      return new ValidationFailedError(`${app} is already your own: it takes no update from a catalogue.`, { reason });
    case 'FORK_NO_CUSTOMER_SIDE':
      return new ValidationFailedError(`${app} has no customer screens to make your own.`, { reason });
    case 'FORK_UNFINISHED':
      return new ConflictError(`${app} is part way through an install or an update. Finish it first.`, 'CONFLICT', { reason });
    case 'ALREADY_FORKED':
      return new ConflictError(
        kind === 'app' ? `${app} is already your own copy.` : `The customer screens of ${app} are already your own.`,
        'CONFLICT',
        { reason, kind },
      );
  }
}

export function appForkRoutes(deps: AppForkRoutesDeps): FastifyPluginAsyncZod {
  const manifests = installsOf(deps.meta);
  const connectionNames = async (): Promise<Map<string, string>> =>
    new Map((await deps.meta.db.selectFrom('adminium_connections').select(['id', 'name']).execute()).map((row) => [row.id, row.name]));
  const installOf = async (request: FastifyRequest, key: string): Promise<InstalledManifest> =>
    requireInstall(manifests, key, selectorOf(request), { kind: 'app', connectionNames, reaches: installReachOf(deps.meta, request) });

  const isSuperAdmin = async (request: FastifyRequest): Promise<boolean> => {
    const server = request.server as { rbac?: { resolve?: (r: FastifyRequest) => Promise<{ superAdmin: boolean }> } };
    return typeof server.rbac?.resolve === 'function' && (await server.rbac.resolve(request)).superAdmin;
  };

  const nameOf = (install: InstalledManifest): string => {
    const name = (install.document as { name?: unknown } | null)?.name;
    return typeof name === 'string' && name.trim() !== '' ? name : install.row.manifestKey;
  };

  /** Whether a copy of `kind` is offered for this install, and if not, the first reason. */
  async function refusalOf(request: FastifyRequest, install: InstalledManifest, kind: ForkKind): Promise<{ reason: ForkRefusal; installs: number } | null> {
    const installs = (await manifests.listByKey(install.row.manifestKey)).filter((one) => one.row.kind === 'app').length;
    if (!ownCodeAllows('ownBuilds').allowed) return { reason: 'OFF_BY_OPERATOR', installs };
    if (!(await isSuperAdmin(request))) return { reason: 'FORK_SUPER_ADMIN', installs };
    if (installs > 1) return { reason: 'FORK_SEVERAL_INSTALLS', installs };
    // The publisher the stored document names: a detached copy may still make its customer screens a build.
    const publisher = (install.document as { publisher?: { id?: unknown } } | null)?.publisher?.id;
    if (install.row.source === FOLDER_SOURCE || deps.files.sourceOf(install.row.manifestKey) === 'folder' || publisher === LOCAL_PUBLISHER_ID) return { reason: 'FORK_OWN_APP', installs };
    if (kind === 'customer' && !surfacesOfInstalled(deps.files, { key: install.row.manifestKey, version: install.row.version }).some((surface) => surface.side === 'customer')) {
      return { reason: 'FORK_NO_CUSTOMER_SIDE', installs };
    }
    if (install.row.status === 'installing' || (await appUpdatesRepo(deps.meta).find(install.row.id)) !== null) return { reason: 'FORK_UNFINISHED', installs };
    if (forkOf(install)?.[kind] !== undefined) return { reason: 'ALREADY_FORKED', installs };
    return null;
  }

  /** The catalogue's row for a key, from the cached feed; null with none. */
  async function catalogRowOf(key: string): Promise<AppCatalogEntry | null> {
    const cached = await deps.store.readCatalogCache();
    if (cached === null || !isCurrentAppCatalogFormat(cached.document)) return null;
    const parsed = appCatalogSchema.safeParse(cached.document);
    return parsed.success ? (parsed.data.apps.find((entry) => entry.key === key) ?? null) : null;
  }

  /** The publisher's releases above `since`, newest first, each with its line in the reader's language. */
  function changesSince(row: AppCatalogEntry | null, since: string, locale: string): ForkStateReply['changes'] {
    if (row === null) return [];
    const listed = (row.changes ?? []).filter((change) => compareSemver(change.version, since) > 0);
    const out = listed.map((change) => ({ version: change.version, line: pickLocalized(change.line, locale) ?? null, security: change.security === true }));
    // The shelf's newest release, when its lines do not reach it: named, with nothing to say.
    if (compareSemver(row.version, since) > 0 && !out.some((change) => change.version === row.version)) out.push({ version: row.version, line: null, security: false });
    return out.sort((a, b) => compareSemver(b.version, a.version));
  }

  const audit = async (request: FastifyRequest, action: string, after: Record<string, unknown>): Promise<void> => {
    await auditRepo(deps.meta).append({
      actorKind: 'user',
      actorId: request.user?.id ?? null,
      actorLabel: request.user?.email ?? 'unknown',
      category: 'app',
      action,
      changes: { after },
    });
  };

  return async (app) => {
    // Raw build bodies, this plugin's scope only (the app routes' idiom).
    app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_request, body, done) => {
      done(null, body);
    });

    app.get(
      '/apps/:key/fork',
      {
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        schema: { params: forkParams, response: { 200: forkStateReply } },
      },
      async (request) => {
        const install = await installOf(request, request.params.key);
        const fork: AppFork | null = forkOf(install);
        const offerOf = async (kind: ForkKind) => {
          const refused = await refusalOf(request, install, kind);
          return refused === null ? { allowed: true } : { allowed: false, reason: refused.reason };
        };
        const row = await catalogRowOf(install.row.manifestKey);
        const locale = (await userPrefsRepo(deps.meta).resolve(request.user?.id ?? null)).locale;
        const build = fork?.customer?.build;
        return {
          key: install.row.manifestKey,
          name: nameOf(install),
          version: install.row.version,
          offer: { app: await offerOf('app'), customer: await offerOf('customer') },
          app: fork?.app === undefined ? null : { at: fork.app.at, byLabel: fork.app.byLabel, version: fork.app.version },
          customer:
            fork?.customer === undefined
              ? null
              : {
                  at: fork.customer.at,
                  byLabel: fork.customer.byLabel,
                  version: fork.customer.version,
                  build:
                    build === undefined
                      ? null
                      : { at: build.at, byLabel: build.byLabel, bytes: build.bytes, files: build.files, integrity: build.integrity, served: deps.builds.has(install.row.id, build.id) },
                },
          changes: fork?.app === undefined ? [] : changesSince(row, fork.app.version, locale),
          repo: row?.repo ?? null,
        };
      },
    );

    app.post(
      '/apps/:key/fork',
      {
        // Trial mode, the hosted profile and the operator's own-builds switch say no before anything is looked up.
        onRequest: [app.requireAuth, refuseOwnCodeHook('ownBuilds')],
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        schema: { params: forkParams, body: forkBody, response: { 200: forkStateReply.pick({ key: true, app: true, customer: true }) } },
      },
      async (request) => {
        const install = await installOf(request, request.params.key);
        const { kind, confirm } = request.body;
        const name = nameOf(install);
        const refused = await refusalOf(request, install, kind);
        if (refused !== null) {
          if (refused.reason === 'OFF_BY_OPERATOR') refuseOwnCode('ownBuilds');
          else throw refusalError(refused.reason, name, kind, refused.installs);
        }
        if (confirm.trim() !== name) {
          throw new ValidationFailedError(`Type ${name} to make your own copy.`, { reason: 'FORK_NAME_MISMATCH' });
        }
        const at = Date.now();
        const stamp = { at, by: request.user?.id ?? null, byLabel: request.user?.email ?? 'unknown', version: install.row.version };
        const next = await manifests.changeFork(install.row.id, (held) => ({ ...(held ?? {}), [kind]: stamp }), at);
        if (kind === 'app') {
          /*
           * Only the running version stays in the store: a staged release of
           * the publisher's would otherwise be what an update picks first, and
           * be refused, ahead of the owner's own newer file.
           */
          for (const version of await deps.store.versions(install.row.manifestKey)) {
            if (version !== install.row.version) await deps.store.removeVersion(install.row.manifestKey, version);
          }
        }
        await audit(request, kind === 'app' ? 'app.forked' : 'app.customer-forked', { key: install.row.manifestKey, installId: install.row.id, kind, version: install.row.version });
        const fork = next;
        return {
          key: install.row.manifestKey,
          app: fork?.app === undefined ? null : { at: fork.app.at, byLabel: fork.app.byLabel, version: fork.app.version },
          customer: fork?.customer === undefined ? null : { at: fork.customer.at, byLabel: fork.customer.byLabel, version: fork.customer.version, build: null },
        };
      },
    );

    app.post(
      '/apps/:key/fork/customer-build',
      {
        // Before the body is read: the session, then the operator's word on own builds and on uploads.
        onRequest: [app.requireAuth, refuseOwnCodeHook('ownBuilds'), refuseOwnCodeHook('packageUploads')],
        preHandler: app.rbac.require(PERMISSIONS.manifestsManage),
        config: { audit: audited('rbac') },
        bodyLimit: FORK_BUILD_LIMITS.maxCompressedBytes,
        schema: { params: forkParams },
      },
      async (request) => {
        const install = await installOf(request, request.params.key);
        const name = nameOf(install);
        if (!(await isSuperAdmin(request))) throw refusalError('FORK_SUPER_ADMIN', name, 'customer', 1);
        if (forkOf(install)?.customer === undefined) {
          throw new ConflictError(`Make the customer screens of ${name} your own first.`, 'CONFLICT', { reason: 'FORK_NOT_MADE' });
        }
        const body = request.body;
        if (!Buffer.isBuffer(body) || body.byteLength === 0) {
          throw new ValidationFailedError('Send the build as a raw application/octet-stream body: the .tgz npm pack makes of a folder holding customer/.', {
            reason: 'FORK_BUILD_REFUSED',
            problem: 'NOT_A_BUILD',
          });
        }
        const tarball = new Uint8Array(body);
        let files;
        try {
          files = readCustomerBuild(tarball);
        } catch (error) {
          const problem = error instanceof ForkBuildRefused ? error.problem : error instanceof AddOnArchiveError ? error.reason : null;
          if (problem === null) throw error;
          const path = error instanceof ForkBuildRefused ? error.path : (error as AddOnArchiveError).entry;
          await audit(request, 'app.customer-build-refused', { key: install.row.manifestKey, installId: install.row.id, problem, bytes: tarball.byteLength });
          throw new ValidationFailedError(`The build was not taken: ${(error as Error).message}`, { reason: 'FORK_BUILD_REFUSED', problem, ...(path === undefined ? {} : { path }) });
        }
        const kept = await deps.builds.keep(install.row.id, files, tarball);
        const at = Date.now();
        const by = request.user?.id ?? null;
        const byLabel = request.user?.email ?? 'unknown';
        await manifests.changeFork(install.row.id, (held) => (held?.customer === undefined ? held : { ...held, customer: { ...held.customer, build: { ...kept, at, by, byLabel } } }), at);
        // The build before this one goes once the record points at this one.
        await deps.builds.prune(install.row.id, kept.id);
        await deps.installed.refresh();
        deps.surfacesChanged?.();
        await audit(request, 'app.customer-build', { key: install.row.manifestKey, installId: install.row.id, integrity: kept.integrity, bytes: kept.bytes, files: kept.files });
        return { key: install.row.manifestKey, integrity: kept.integrity, bytes: kept.bytes, files: kept.files };
      },
    );
  };
}
