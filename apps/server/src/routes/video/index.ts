// SPDX-License-Identifier: MIT
/**
 * The video seam's routes (`video-provider@1`, `video/service.ts`).
 *
 *     POST /api/v1/video/uploads                  an upload address for one record's column (a lesson editor)
 *     GET  /api/v1/video/assets/:id               where a film stands: waiting, processing, ready, errored, deleted
 *     POST /api/v1/integrations/video/webhook     where the service tells of a film or the account's hours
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
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { auditEntityKeyPart } from '@adminium/meta';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import { AppError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import type { RowAction } from '../../rbac/row-limits.js';
import { tagRoutes } from '../../security/route-audience.js';
import { hoursUsedUp, VideoProviderError } from '../../video/provider.js';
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
        const table = (await deps.tableIdOf(body.connectionId, body.table)) ?? body.table;
        const permission = `table:${body.connectionId}:${table}:update`;
        if (!(await request.can(permission))) throw new ForbiddenError(`You need update on ${table} to upload a film for it.`, 'FORBIDDEN', { permission });
        if (!(await deps.reachesRecord(request, { connectionId: body.connectionId, table, recordId: body.recordId }, 'update'))) {
          throw new NotFoundError('Record not found.');
        }
        const column = await deps.columnOf(body.connectionId, table, body.column);
        if (column === null) throw new ValidationFailedError(`${table} has no file column ${body.column}.`, { column: 'unknown' });
        let made;
        try {
          made = await deps.video.createUpload(
            { connectionId: body.connectionId, entityTable: auditEntityKeyPart(table), entityId: auditEntityKeyPart(body.recordId), column: column.name },
            { title: body.title, createdBy: userId },
          );
        } catch (error) {
          if (hoursUsedUp(error)) throw new VideoHoursUsedUpError((error as VideoProviderError).code);
          request.log.warn({ err: error }, 'the video service refused an upload');
          throw new VideoUnavailableError();
        }
        await app.rbac.audit(request, {
          category: 'data',
          action: 'video.upload',
          connectionId: body.connectionId,
          changes: { after: { videoId: made.video.id, table, recordId: body.recordId, column: column.name } },
        });
        return { data: { ...view(made.video), uploadUrl: made.upload.uploadUrl, expiresAt: made.upload.expiresAt, maxBytes: made.upload.maxBytes } };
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

export function videoWebhookRoutes(deps: { video: VideoService; now?: () => number }): FastifyPluginAsync {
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
  };
}
