// SPDX-License-Identifier: MIT
/**
 * A site's pictures and fonts, through its door, and nothing
 * else:
 *
 *  - `GET /x/sites/api/<app>/pictures/<spot>`: a picture the published copy
 *    names, from the app's spots (`sites/pictures.ts`), cleaned;
 *  - `GET /x/sites/api/<app>/pictures/<entry>/<row>/<column>/<file>`: a row's
 *    picture only through a `site` entry that shows that column as a picture,
 *    the row read under the entry's own conditions, its column naming exactly
 *    this file, served by the public API's own rules
 *    (`public-api/picture-serve.ts`);
 *  - `GET /x/sites/fonts/<app>/<file>`: a face the published copy lists,
 *    woff2 only (`sites/pictures.ts`).
 *
 * Every one is gated as the rest of the door (published, side on, surface
 * open, reachable); every refusal is the door's one "not available".
 */
import type { Dialect } from '@adminium/engine';
import { filesRepo, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { RecordFilter } from '../../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { runList } from '../../crud/list.js';
import { parseRecordId, pkLabel } from '../../crud/records.js';
import type { FileStore } from '../../files/store.js';
import { combinePredicates } from '../../public-api/claim.js';
import { createPictureCache, matchesTag, pictureHeaders, PictureRefused } from '../../public-api/picture.js';
import { pictureFileFits, sendPictureFile } from '../../public-api/picture-serve.js';
import { createPictureStore } from '../../public-api/picture-store.js';
import { fileIdOf } from '../../public-api/private-file.js';
import { mandatoryAt } from '../../public-api/relative-filters.js';
import type { CompiledResource } from '../../public-api/scope.js';
import { publishedSite } from '../../sites/document.js';
import { createSitePictureCache, siteFontFile, siteSpotFile } from '../../sites/pictures.js';
import type { SiteScope } from '../../sites/scope.js';
import { X_PREFIX } from '../x-door/prefix.js';

export const SITE_FONTS = `${X_PREFIX}/sites/fonts`;

const APP = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
const NAME = z.string().min(1).max(64);

export interface SiteMediaContext {
  meta: MetaDb;
  storage: FileStore | undefined;
  api: string;
  open: (request: FastifyRequest, appKey: string) => Promise<boolean>;
  siteAppDir: (app: string) => string | null;
  unavailable: (reply: FastifyReply) => Promise<FastifyReply>;
  /** The requests answered with a file: the door's headers leave its own policy and cache time. */
  files: WeakSet<FastifyRequest>;
  entryOf: (
    request: FastifyRequest,
    reply: FastifyReply,
    appKey: string,
    entry: string,
  ) => Promise<FastifyReply | { scope: SiteScope; resource: CompiledResource; view: SnapshotView; table: ResolvedTable; handle: { db: Parameters<typeof runList>[0]['db']; dialect: Dialect } }>;
}

export function registerSiteMedia(server: FastifyInstance, ctx: SiteMediaContext): void {
  const app = server.withTypeProvider<ZodTypeProvider>();
  const spots = createSitePictureCache();
  const rowPictures = { storage: ctx.storage, kept: ctx.storage === undefined ? null : createPictureStore(ctx.storage, 'served', async (fileId) => (await filesRepo(ctx.meta).findById(fileId)) !== null), cache: createPictureCache() };

  /** The published copy of an app this request may see, with its folder; null for none. */
  async function published(request: FastifyRequest, appKey: string) {
    if (!(await ctx.open(request, appKey))) return null;
    const dir = ctx.siteAppDir(appKey);
    const document = dir === null ? null : await publishedSite(dir);
    return dir === null || document === null ? null : { dir, document };
  }

  app.get(
    `${ctx.api}/:app/pictures/:spot`,
    { config: { rateLimitBucket: 'sites-door' }, schema: { hide: true, params: z.object({ app: APP, spot: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/) }) } },
    async (request, reply) => {
      const site = await published(request, request.params.app);
      const file = site === null ? null : siteSpotFile(site.dir, site.document, request.params.spot);
      if (file === null) return ctx.unavailable(reply);
      let picture;
      try {
        picture = spots.cleaned(file);
      } catch (error) {
        if (!(error instanceof PictureRefused)) throw error;
        request.log.info({ spot: request.params.spot, reason: error.message }, 'a site picture was not served');
        return ctx.unavailable(reply);
      }
      ctx.files.add(request);
      if (matchesTag(request.headers['if-none-match'], picture.etag)) {
        reply.headers(pictureHeaders(picture, request.params.spot));
        return reply.code(304).send();
      }
      reply.headers(pictureHeaders(picture, request.params.spot, picture.bytes.length));
      return reply.send(picture.bytes);
    },
  );

  app.get(
    `${ctx.api}/:app/pictures/:entry/:row/:column/:file`,
    { config: { rateLimitBucket: 'sites-door' }, schema: { hide: true, params: z.object({ app: APP, entry: NAME, row: z.string().min(1).max(200), column: z.string().min(1).max(128), file: NAME }) } },
    async (request, reply) => {
      const { app: appKey, entry, row, column, file: fileId } = request.params;
      const found = await ctx.entryOf(request, reply, appKey, entry);
      if ('statusCode' in found) return found;
      const { resource, table, scope, handle, view } = found;
      // Only a column the entry shows as a picture, to anyone.
      if (!(resource.pictures ?? []).includes(column) || !resource.expose.includes(column) || (resource.files ?? []).includes(column)) return ctx.unavailable(reply);
      let pk;
      try {
        pk = parseRecordId(table, row);
      } catch {
        return ctx.unavailable(reply);
      }
      // The row, read as the entry reads it; its column must name this very file.
      const byKey: RecordFilter[] = Object.entries(pk).map(([name, value]) => ({ column: name, op: 'eq', value }) as RecordFilter);
      const keyFilter: RecordFilter = byKey.length === 1 ? byKey[0]! : { and: byKey };
      let value: unknown;
      try {
        const result = await runList({
          db: handle.db,
          view,
          table,
          params: { limit: 1, count: 'none' },
          canReadPii: false,
          dialect: handle.dialect,
          mandatory: combinePredicates(mandatoryAt(resource.where, table, scope.timezone), keyFilter) ?? keyFilter,
          exposeColumns: [column],
        });
        value = result.data[0]?.[column];
      } catch {
        return ctx.unavailable(reply);
      }
      if (fileIdOf(value) !== fileId) return ctx.unavailable(reply);
      const stored = await filesRepo(ctx.meta).findById(fileId);
      if (!pictureFileFits(stored, { connectionId: scope.connectionId, tableId: table.id, entityId: pkLabel(table, pk) })) return ctx.unavailable(reply);
      ctx.files.add(request);
      return sendPictureFile(request, reply, stored, column, rowPictures, {
        none: () => {
          ctx.files.delete(request);
          return ctx.unavailable(reply);
        },
        busy: () => {
          ctx.files.delete(request);
          return reply.status(503).header('retry-after', '1').send({ state: 'busy' });
        },
      });
    },
  );

  app.get(
    `${SITE_FONTS}/:app/:file`,
    { config: { rateLimitBucket: 'sites-door' }, schema: { hide: true, params: z.object({ app: APP, file: z.string().min(1).max(80) }) } },
    async (request, reply) => {
      const site = await published(request, request.params.app);
      const bytes = site === null ? null : siteFontFile(site.dir, site.document, request.params.file);
      if (bytes === null) return ctx.unavailable(reply);
      ctx.files.add(request);
      return reply
        .header('content-type', 'font/woff2')
        .header('content-length', String(bytes.length))
        .header('x-content-type-options', 'nosniff')
        .header('cache-control', 'public, max-age=300, must-revalidate')
        .send(bytes);
    },
  );
}
