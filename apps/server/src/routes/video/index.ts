// SPDX-License-Identifier: MIT
/**
 * The video seam's routes (`video-provider@1`, `video/service.ts`).
 *
 *     POST /api/v1/video/uploads                  an upload address for one record's column (a lesson editor)
 *     GET  /api/v1/video/assets/:id               where a film stands: waiting, processing, ready, errored, deleted
 *     POST /api/v1/video/from-file                a film already kept here (a video Studio made) sent by pull link
 *     GET  /api/v1/integrations/video/pull/<token> the film's bytes, for the service, by a link an hour long
 *     POST /api/v1/integrations/video/webhook     where the service tells of a film or the account's hours
 *
 * ── A FILM ALREADY HERE ────────────────────────────────────────────────────
 * A video kept as a file (one Adminium Studio rendered, one uploaded before
 * the school had video) is handed to the service by a pull link: the
 * service fetches it itself, so its bytes never pass through a browser. The
 * link is a presigned address when the file is in an S3 bucket, else a link
 * to this server signed for that one file and an hour (it needs
 * `ADMINIUM_PUBLIC_ORIGIN`, the address the service can reach). The person
 * needs `update` on the record, and the file must be a video of this
 * database they uploaded and may still read, or one of that record's own.
 *
 * ── THE UPLOAD ─────────────────────────────────────────────────────────────
 * A signed-in person with `update` on the table, and on that row as their
 * role reaches it, asks for an upload for one column of one record. The
 * service makes the film's place and an address the browser PUTs the file
 * to, straight, never through this server (a film is gigabytes). The film's
 * row here keeps the record it is for, and its `vid_` id is what the editor
 * then writes into that column. A link for it is handed out only for that
 * record and column (`routes/public/media.ts`), so the id named in another
 * row plays nothing.
 *
 * ── THE WEBHOOK ────────────────────────────────────────────────────────────
 * No session: its signature is the gate (`adminium-video-signature`, over the
 * exact bytes, five minutes either way). A delivery whose signature does not
 * hold is a 401 and changes nothing; one that holds is a 200 even for an
 * event of a film this server does not know, so the service stops sending it.
 */
import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { auditEntityKeyPart, filesRepo, type MetaDb, type StoredFile } from '@adminium/meta';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import { AppError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import type { FileStore } from '../../files/store.js';
import type { RowAction } from '../../rbac/row-limits.js';
import { tagRoutes } from '../../security/route-audience.js';
import { hoursUsedUp, VideoProviderError } from '../../video/provider.js';
import { refuseToSendOut, staysHere } from '../../special/outside.js';
import type { VideoService } from '../../video/service.js';
import { requireUserId } from '../exports/source.js';

/** The largest webhook delivery taken: an event is a few hundred bytes. */
export const VIDEO_WEBHOOK_BODY_LIMIT = 64 * 1024;
/** How often a film still being made is asked of the service when its state is read (a webhook that cannot reach a laptop). */
export const VIDEO_STATE_ASK_MS = 5_000;

export const videoUploadBody = z
  .object({
    connectionId: z.string().min(1).max(64),
    table: z.string().min(1).max(256),
    column: z.string().min(1).max(128),
    recordId: z.string().min(1).max(200),
    title: z.string().max(200).optional(),
  })
  .strict();

const videoView = z.object({
  id: z.string(),
  state: z.enum(['waiting', 'processing', 'ready', 'errored', 'deleted']),
  durationMs: z.number().nullable(),
  error: z.string().nullable(),
  column: z.string(),
  recordId: z.string(),
});

export const videoUploadReply = z.object({
  data: videoView.extend({
    /** Where the browser PUTs the file, once: no header but `content-type`. */
    uploadUrl: z.string(),
    expiresAt: z.string(),
    maxBytes: z.number().nullable(),
  }),
});

export const videoAssetReply = z.object({ data: videoView });

export const videoFromFileBody = videoUploadBody.extend({ fileId: z.string().min(1).max(64) }).strict();

/** How long a pull link lasts: the service fetches at once, and a large film takes minutes. */
export const VIDEO_PULL_SECONDS = 3_600;

/** The key a pull link is signed under: its own, derived from the secret. */
export function videoPullKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'adminium-video-pull-v1', 'pull', 32));
}

/** A pull link's token: the file and its end, signed. */
export function signVideoPull(key: Buffer, fileId: string, expiresAt: number): string {
  const payload = Buffer.from(JSON.stringify([fileId, expiresAt])).toString('base64url');
  return `${payload}.${createHmac('sha256', key).update(payload).digest('base64url')}`;
}

/** The file a pull token names while it lasts; null for anything else. */
export function readVideoPull(key: Buffer, token: string, now: number): string | null {
  if (token.length > 512) return null;
  const [payload, signature, extra] = token.split('.');
  if (payload === undefined || signature === undefined || extra !== undefined) return null;
  const expected = createHmac('sha256', key).update(payload).digest();
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const [fileId, expiresAt] = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as [unknown, unknown];
    return typeof fileId === 'string' && typeof expiresAt === 'number' && expiresAt > now ? fileId : null;
  } catch {
    return null;
  }
}

/** The 402 an upload gets when the account's stored hours are full, or its pay-as-you-go cap is met. */
export class VideoHoursUsedUpError extends AppError {
  constructor(code: string | null) {
    super(402, 'VIDEO_HOURS_USED_UP', 'This school has used its video hours for this month. Add hours, or wait for the new month.', code === null ? undefined : { reason: code });
  }
}

/** The 503 when the service cannot be reached or answered oddly: try again later. */
export class VideoUnavailableError extends AppError {
  constructor() {
    super(503, 'VIDEO_UNAVAILABLE', 'The video service could not be reached. Try again in a minute.');
  }
}

export interface VideoRoutesDeps {
  video: VideoService;
  /** The table by the id the database gives it, however the screen named it. */
  tableIdOf: (connectionId: string, table: string) => Promise<string | null>;
  /** The file column, as the table has it: null when it has no file column of that name. */
  columnOf: (connectionId: string, tableId: string, column: string) => Promise<{ name: string } | null>;
  /** Whether the record is there, and one the person's role reaches for this action: for them any other is not there. */
  reachesRecord: (request: FastifyRequest, record: { connectionId: string; table: string; recordId: string }, action: RowAction) => Promise<boolean>;
  /** The files, for a film already kept here, and the marks that keep a table's rows on this server. */
  meta: MetaDb;
  storage?: FileStore | undefined;
  /** Whether the person may read a file where it hangs now (`files/read-rule.ts`). */
  mayReadFile: (request: FastifyRequest, file: StoredFile) => Promise<boolean>;
  /** The address the service reaches this server at (`ADMINIUM_PUBLIC_ORIGIN`); without it a file on this disk cannot be pulled. */
  publicOrigin?: (() => string | undefined) | undefined;
  /** `ADMINIUM_SECRET`: pull links are signed under a key derived from it. */
  secret?: string | undefined;
  now?: () => number;
}

export function videoRoutes(deps: VideoRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    const now = deps.now ?? Date.now;
    const asked = new Map<string, number>();

    const view = (video: { id: string; state: z.infer<typeof videoView>['state']; durationMs: number | null; error: string | null; column: string; entityId: string }) => ({
      id: video.id,
      state: video.state,
      durationMs: video.durationMs,
      error: video.error,
      column: video.column,
      recordId: video.entityId,
    });

    app.post(
      '/video/uploads',
      { config: { audit: audited('rbac') }, schema: { body: videoUploadBody, response: { 200: videoUploadReply } } },
      async (request) => {
        const userId = requireUserId(request);
        const body = request.body;
        const { table, column, target } = await recordColumn(request, body);
        let made;
        try {
          made = await deps.video.createUpload(target, { title: body.title, createdBy: userId });
        } catch (error) {
          if (hoursUsedUp(error)) throw new VideoHoursUsedUpError((error as VideoProviderError).code);
          request.log.warn({ err: error }, 'the video service refused an upload');
          throw new VideoUnavailableError();
        }
        await app.rbac.audit(request, {
          category: 'data',
          action: 'video.upload',
          connectionId: body.connectionId,
          changes: { after: { videoId: made.video.id, table, recordId: body.recordId, column } },
        });
        return { data: { ...view(made.video), uploadUrl: made.upload.uploadUrl, expiresAt: made.upload.expiresAt, maxBytes: made.upload.maxBytes } };
      },
    );

    /** The record and its file column, as the upload and the hand-over both ask them. */
    const recordColumn = async (request: FastifyRequest, body: { connectionId: string; table: string; column: string; recordId: string }) => {
      const table = (await deps.tableIdOf(body.connectionId, body.table)) ?? body.table;
      const permission = `table:${body.connectionId}:${table}:update`;
      if (!(await request.can(permission))) throw new ForbiddenError(`You need update on ${table} to put a film in it.`, 'FORBIDDEN', { permission });
      // Neither a film nor its title goes out for a row of a special table; said before the row is looked for, so the answer does not tell whether it is there.
      await refuseToSendOut(deps.meta, [{ connectionId: body.connectionId, table }]);
      if (!(await deps.reachesRecord(request, { connectionId: body.connectionId, table, recordId: body.recordId }, 'update'))) throw new NotFoundError('Record not found.');
      const column = await deps.columnOf(body.connectionId, table, body.column);
      if (column === null) throw new ValidationFailedError(`${table} has no file column ${body.column}.`, { column: 'unknown' });
      return { table, column: column.name, target: { connectionId: body.connectionId, entityTable: auditEntityKeyPart(table), entityId: auditEntityKeyPart(body.recordId), column: column.name } };
    };

    app.post(
      '/video/from-file',
      { config: { audit: audited('rbac') }, schema: { body: videoFromFileBody, response: { 200: videoAssetReply } } },
      async (request) => {
        const userId = requireUserId(request);
        const body = request.body;
        const { table, column, target } = await recordColumn(request, body);
        if (deps.storage === undefined) throw new NotFoundError('File not found.');
        const file = await filesRepo(deps.meta).findById(body.fileId);
        // A video of this database: this record's own, or one the person uploaded and may still read where it hangs
        // now (another person's row may have taken it since). Anything else is no file of theirs.
        const theirs =
          file !== null &&
          file.deletedAt === null &&
          file.entityConnectionId === body.connectionId &&
          file.mime.startsWith('video/') &&
          ((file.entityTable === target.entityTable && file.entityId === target.entityId) || (file.uploadedBy === userId && (await deps.mayReadFile(request, file))));
        if (!theirs) throw new NotFoundError('File not found.');
        // The file may hang on another table than the row it is meant for: that one is asked too.
        await refuseToSendOut(deps.meta, [{ connectionId: file.entityConnectionId, table: file.entityTable }]);
        const presigned = deps.storage.presign === undefined ? null : await deps.storage.presign(file, { expiresInSeconds: VIDEO_PULL_SECONDS, contentType: file.mime, contentDisposition: 'attachment' }).catch(() => null);
        let url: string;
        if (presigned !== null) {
          url = presigned.url;
        } else if (deps.publicOrigin?.() !== undefined && deps.secret !== undefined) {
          url = `${deps.publicOrigin()!.replace(/\/+$/, '')}/api/v1/integrations/video/pull/${signVideoPull(videoPullKey(deps.secret), file.id, now() + VIDEO_PULL_SECONDS * 1000)}`;
        } else {
          throw new AppError(409, 'VIDEO_UNREACHABLE', 'The video service cannot reach this file: keep files in a bucket, or set ADMINIUM_PUBLIC_ORIGIN.');
        }
        let video;
        try {
          video = await deps.video.createFromUrl(target, { url, title: body.title ?? file.filename, createdBy: userId });
        } catch (error) {
          if (hoursUsedUp(error)) throw new VideoHoursUsedUpError((error as VideoProviderError).code);
          request.log.warn({ err: error }, 'the video service refused a film by pull link');
          throw new VideoUnavailableError();
        }
        await app.rbac.audit(request, {
          category: 'data',
          action: 'video.from-file',
          connectionId: body.connectionId,
          changes: { after: { videoId: video.id, fileId: file.id, table, recordId: body.recordId, column } },
        });
        return { data: view(video) };
      },
    );

    app.get(
      '/video/assets/:id',
      { config: { audit: auditExempt('reads where one film stands; the upload that made it is audited') }, schema: { params: z.object({ id: z.string().min(1).max(64) }), response: { 200: videoAssetReply } } },
      async (request) => {
        requireUserId(request);
        let video = await deps.video.find(request.params.id);
        if (video === null) throw new NotFoundError('Film not found.');
        const permission = `table:${video.connectionId}:${video.entityTable}:read`;
        if (!(await request.can(permission))) throw new NotFoundError('Film not found.');
        if (!(await deps.reachesRecord(request, { connectionId: video.connectionId, table: video.entityTable, recordId: video.entityId }, 'read'))) {
          throw new NotFoundError('Film not found.');
        }
        // Still being made: ask the service now and then, for a server its webhook cannot reach.
        if ((video.state === 'waiting' || video.state === 'processing') && now() - (asked.get(video.id) ?? 0) >= VIDEO_STATE_ASK_MS) {
          asked.set(video.id, now());
          if (asked.size > 1000) asked.clear();
          try {
            const asset = await deps.video.provider.getAsset(video.assetId);
            if (asset.status === 'ready') await deps.video.handle({ type: 'asset.ready', asset });
            else if (asset.status === 'errored') await deps.video.handle({ type: 'asset.errored', asset });
            else if (asset.status === 'preparing' && video.state === 'waiting') await deps.video.handle({ type: 'asset.restored', asset });
            video = (await deps.video.find(video.id)) ?? video;
          } catch (error) {
            request.log.debug({ err: error }, 'the video service was not asked where a film stands');
          }
        }
        return { data: view(video) };
      },
    );
  };
}

export function videoWebhookRoutes(deps: { video: VideoService; meta: MetaDb; storage?: FileStore | undefined; secret?: string | undefined; now?: () => number }): FastifyPluginAsync {
  return async (app) => {
    // A service this installation signed up with, calling back: kept while public pages are hidden.
    tagRoutes(app, 'staff');
    // Every content type, kept as text: the signature is over these bytes.
    app.removeAllContentTypeParsers();
    app.addContentTypeParser('*', { parseAs: 'string', bodyLimit: VIDEO_WEBHOOK_BODY_LIMIT }, (_request, body, done) => {
      done(null, body);
    });
    app.post(
      '/integrations/video/webhook',
      {
        config: {
          rateLimitBucket: 'payment-webhook',
          csrf: 'exempt',
          audit: auditExempt('the video service calling back; the film rows it changes are the record, and a bad signature is refused unlogged'),
        },
        schema: { hide: true },
      },
      async (request, reply) => {
        const headers: Record<string, string | undefined> = {};
        for (const [name, value] of Object.entries(request.headers)) headers[name.toLowerCase()] = Array.isArray(value) ? value[0] : value;
        const raw = typeof request.body === 'string' ? request.body : '';
        const at = (deps.now ?? Date.now)();
        if (!deps.video.provider.verifyWebhook(raw, headers, at)) return reply.status(401).send({ received: false });
        // Signed, but of a kind this server does not act on: taken, so the service stops sending it.
        const event = deps.video.provider.parseWebhook(raw, headers, at);
        if (event === null) return reply.status(200).send({ received: true });
        await deps.video.handle(event);
        return reply.status(200).send({ received: true });
      },
    );

    // The service fetching a film already kept here, by the link `POST /video/from-file` signed for it.
    app.get(
      // The token as the rest of the path: longer than a route's parameter may be (`maxParamLength`).
      '/integrations/video/pull/*',
      {
        config: { rateLimitBucket: 'payment-webhook', audit: auditExempt('the video service reading one film by a link an hour long; the hand-over that signed it is audited') },
        schema: { hide: true, params: z.object({ '*': z.string().min(1).max(512) }) },
      },
      async (request, reply) => {
        if (deps.storage === undefined || deps.secret === undefined) return reply.status(404).send();
        const fileId = readVideoPull(videoPullKey(deps.secret), (request.params as { '*': string })['*'], (deps.now ?? Date.now)());
        // In the bin or not: the row lets its file go as it takes the film, often before the service has fetched it
        // (a bucket's own link reads it then too). A file gone for good does not open.
        const file = fileId === null ? null : await filesRepo(deps.meta).findById(fileId);
        if (file === null) return reply.status(404).send();
        // Signed before its table was marked special: the link opens nothing any more.
        if (await staysHere(deps.meta, [{ connectionId: file.entityConnectionId, table: file.entityTable }])) return reply.status(404).send();
        let opened;
        try {
          opened = await deps.storage.open(file);
        } catch {
          return reply.status(404).send();
        }
        reply.headers({ 'content-type': file.mime, 'content-length': String(opened.sizeBytes), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
        return reply.send(opened.stream as unknown as never);
      },
    );
  };
}
