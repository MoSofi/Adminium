// SPDX-License-Identifier: MIT
/**
 * POINTS TO CHECK: what an app or an add-on decided for every business that
 * runs it, and what a business has a lawyer or a tax adviser look at in its
 * own country. See `points/view.ts` for what is read and how.
 *
 *   GET    /points                          every install this person looks after, with its points and their marks
 *   GET    /points/open                     per install, how many are open (its card in Studio › Apps)
 *   PUT    /points/installs/:install/:point mark one as checked, at the rev that was read
 *   DELETE /points/installs/:install/:point open it again
 *
 * An app's points belong to whoever writes its legal texts:
 * `legal:<grantKey>:edit` OF THAT INSTALL, or the privacy action. An add-on's
 * reach every app beside it: the privacy action alone. A signed-in person
 * only: an API key checks nothing with a lawyer. An install somebody may not
 * mark, one that has no points and one that is not there answer the same.
 *
 * Marking names the rev that was read. An update may have changed the wording
 * while the page was open: then the answer is 409, and the page reads again.
 *
 * Audited (`points.mark`, `points.reopen`) with the point and its rev; the
 * name and the note somebody typed stay out of the log.
 *
 * A better wording for everybody is suggested to the app's publisher from the
 * person's own browser. There is no route for it, and this server sends nothing.
 */
import { POINT_KEY_MAX } from '@adminium/manifest';
import { pointMarksRepo, userPrefsRepo, type InstalledManifest, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Kysely } from 'kysely';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import type { SourceDatabase } from '../../connections/manager.js';
import { ConflictError, ForbiddenError, ValidationFailedError } from '../../errors.js';
import { grantKeyOf, installsOf } from '../../installs/resolve.js';
import type { IdentityDeps } from '../../legal/identity.js';
import { countryOf, installPointsView, openPoints, pointInstallOf, type PointInstall } from '../../points/view.js';
import { getPrincipal } from '../../rbac/principal.js';
import { PERMISSIONS, appLegalPermission } from '../../rbac/permissions.js';

export interface PointRoutesDeps {
  meta: MetaDb;
  /** An install's own database: its country is read from its settings. */
  dataFor?: ((connectionId: string) => Promise<Kysely<SourceDatabase>>) | undefined;
}

const DAY_MS = 86_400_000;
export const CHECKED_BY_MAX = 200;
export const POINT_NOTE_MAX = 2000;

const pointParams = z.object({ install: z.string().min(1).max(64), point: z.string().max(POINT_KEY_MAX).regex(/^[a-z][a-z0-9-]*$/) });
const rev = z.number().int().min(1);
const markBody = z
  .object({
    /** The rev the person read. */
    rev,
    checkedBy: z.string().trim().min(1).max(CHECKED_BY_MAX),
    /** The day it was checked. */
    checkedOn: z.iso.date(),
    note: z.string().trim().max(POINT_NOTE_MAX).optional(),
  })
  .strict();
const reopenQuery = z.object({ rev: z.coerce.number().int().min(1) });

const placeShape = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('legal'), text: z.string() }),
  z.object({ kind: z.literal('words'), scope: z.string(), tag: z.string(), part: z.string(), key: z.string(), mayOpen: z.boolean() }),
  z.object({ kind: z.literal('email'), name: z.string(), id: z.string().nullable() }),
  z.object({ kind: z.literal('setting'), name: z.string(), page: z.string().nullable() }),
]);
const markShape = z.object({ rev: z.number(), by: z.string(), on: z.string(), note: z.string().nullable(), markedAt: z.number(), markedByName: z.string().nullable() });
const installShape = z.object({
  installId: z.string(),
  kind: z.enum(['app', 'add-on']),
  key: z.string(),
  address: z.string(),
  name: z.string(),
  version: z.string(),
  /** Where a wording is suggested to the publisher; null: nowhere. */
  repository: z.string().nullable(),
  country: z.object({ code: z.string().nullable(), source: z.enum(['app', 'server']).nullable() }),
  countrySetting: placeShape.nullable(),
  points: z.array(
    z.object({
      key: z.string(),
      rev: z.number(),
      ask: z.enum(['lawyer', 'tax']),
      countries: z.array(z.string()).nullable(),
      concerns: z.boolean(),
      title: z.string(),
      does: z.string(),
      why: z.string(),
      choice: z.string(),
      where: z.array(placeShape),
      checked: markShape.nullable(),
      earlier: markShape.nullable(),
    }),
  ),
});
const pointsReply = z.object({ data: z.object({ installs: z.array(installShape) }) });
const openReply = z.object({ data: z.object({ installs: z.array(z.object({ installId: z.string(), kind: z.enum(['app', 'add-on']), address: z.string(), open: z.number() })) }) });
const installReply = z.object({ data: installShape });

export function pointRoutes(deps: PointRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    const { meta } = deps;
    const manifests = installsOf(meta);
    const identityDeps: IdentityDeps = { meta, dataFor: deps.dataFor };
    const refuse = () => new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { reason: 'NO_POINTS_ACCESS' });

    function actorOf(request: FastifyRequest): string {
      if (request.apiKeyPrincipal != null) throw new ForbiddenError('Points to check are marked by a signed-in person, not an API key.', 'FORBIDDEN');
      const principal = getPrincipal(request);
      if (principal === null) throw refuse();
      return principal.id;
    }
    const mayMark = async (request: FastifyRequest, install: InstalledManifest): Promise<boolean> =>
      (install.row.kind === 'app' && (await request.can(appLegalPermission(grantKeyOf(install.row))))) || (await request.can(PERMISSIONS.privacyManage));

    /** The installs with points this person looks after: the apps first, by name. */
    async function reached(request: FastifyRequest): Promise<PointInstall[]> {
      const out: PointInstall[] = [];
      for (const kind of ['app', 'add-on'] as const) {
        const found: PointInstall[] = [];
        for (const install of await manifests.list(kind)) {
          if (install.row.status !== 'installed') continue;
          const one = pointInstallOf(install);
          if (one !== null && (await mayMark(request, install))) found.push(one);
        }
        found.sort((a, b) => grantKeyOf(a.install.row).localeCompare(grantKeyOf(b.install.row)));
        out.push(...found);
      }
      return out;
    }

    /** The install, then this person's grant of it, then its point at the rev they read. */
    async function pointFor(request: FastifyRequest, installId: string, key: string, readRev: number): Promise<{ actor: string; one: PointInstall }> {
      const actor = actorOf(request);
      const install = await manifests.findById(installId);
      if (install === null || install.row.status !== 'installed' || !(await mayMark(request, install))) throw refuse();
      const one = pointInstallOf(install);
      if (one === null) throw refuse();
      const point = one.points.list.find((found) => found.key === key);
      if (point === undefined || point.rev !== readRev) {
        throw new ConflictError('This point has changed since you opened the page. Read it again first.', 'POINT_CHANGED', { point: key, rev: point?.rev ?? null });
      }
      return { actor, one };
    }

    const viewFor = async (request: FastifyRequest, actor: string, one: PointInstall) =>
      installPointsView(identityDeps, one, { locale: (await userPrefsRepo(meta).resolve(actor)).locale, can: (permission) => request.can(permission) });

    const read = { onRequest: app.requireAuth, config: { audience: 'staff' as const, audit: auditExempt('reading the points to check changes nothing') } };
    const write = { onRequest: app.requireAuth, config: { audience: 'staff' as const, audit: audited('rbac') } };

    app.get('/points', { ...read, schema: { response: { 200: pointsReply } } }, async (request) => {
      const actor = actorOf(request);
      const installs = [];
      for (const one of await reached(request)) installs.push(await viewFor(request, actor, one));
      return { data: { installs } };
    });

    app.get('/points/open', { ...read, schema: { response: { 200: openReply } } }, async (request) => {
      actorOf(request);
      const found = await reached(request);
      const marks = await pointMarksRepo(meta).ofInstalls(found.map((one) => one.install.row.id));
      const installs = [];
      for (const one of found) {
        const { row } = one.install;
        const open = openPoints(one.points, (await countryOf(identityDeps, one)).code, marks.filter((mark) => mark.manifestId === row.id));
        installs.push({ installId: row.id, kind: row.kind === 'add-on' ? ('add-on' as const) : ('app' as const), address: grantKeyOf(row), open });
      }
      return { data: { installs } };
    });

    app.put('/points/installs/:install/:point', { ...write, schema: { params: pointParams, body: markBody, response: { 200: installReply } } }, async (request) => {
      const { body, params } = request;
      const { actor, one } = await pointFor(request, params.install, params.point, body.rev);
      const now = app.rbac.now();
      // A day ahead of UTC is somebody's today; past that it has not happened yet.
      if (Date.parse(`${body.checkedOn}T00:00:00Z`) > now + DAY_MS) throw new ValidationFailedError('The day it was checked is in the future.', { field: 'checkedOn' });
      const note = body.note === undefined || body.note === '' ? null : body.note;
      await pointMarksRepo(meta).put({ manifestId: one.install.row.id, point: params.point, rev: body.rev, checkedBy: body.checkedBy, checkedOn: body.checkedOn, note, markedAt: now, markedBy: actor });
      await app.rbac.audit(request, { category: 'settings', action: 'points.mark', changes: { after: { scope: one.install.row.id, app: grantKeyOf(one.install.row), point: params.point, rev: body.rev, checkedOn: body.checkedOn } } });
      return { data: await viewFor(request, actor, one) };
    });

    app.delete('/points/installs/:install/:point', { ...write, schema: { params: pointParams, querystring: reopenQuery, response: { 200: installReply } } }, async (request) => {
      const { params, query } = request;
      const { actor, one } = await pointFor(request, params.install, params.point, query.rev);
      if (await pointMarksRepo(meta).remove(one.install.row.id, params.point, query.rev)) {
        await app.rbac.audit(request, { category: 'settings', action: 'points.reopen', changes: { before: { scope: one.install.row.id, app: grantKeyOf(one.install.row), point: params.point, rev: query.rev } } });
      }
      return { data: await viewFor(request, actor, one) };
    });
  };
}
