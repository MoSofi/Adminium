// SPDX-License-Identifier: MIT
/**
 * Gated media: a lesson's film played by the people the course is open to
 * (plan 92, LA3).
 *
 *     POST /public/media/:ref/:rowId/:column   a signed link for the file the row's column names
 *     GET  /public/media/:token                the file, with byte ranges, to a <video>, <audio> or <track>
 *     PUT  /public/media/positions             where the signed-in person stopped, a few places at once
 *     GET  /public/media/positions             where they stopped, for some rows of one entry
 *
 * ── WHY A LINK ─────────────────────────────────────────────────────────────
 * `GET /public/files` serves a person's file to a page that sends their
 * session as a header, whole, as a download or a picture. A `<video src>`
 * sends no header, asks for a film piece by piece and must not wait for a
 * gigabyte. So the page asks for a link (with its key and session, through
 * the entry's whole scope, as the files route reads a row) and hands the
 * link to the player. The link is bound to the key, the session, the entry,
 * the row, the column and the file (`public-api/media-token.ts`); every
 * request for it checks them again: the key still live and the entry still
 * playing that column, the session still open (signing out, "end every
 * session" and its own end stop the film at its next piece), the row still
 * one this session may read through the entry (a membership that ended, a ban,
 * a lesson hidden or moved stop it too), the file still the one that row
 * holds. The answer about the row is shared for two seconds
 * (`brief-memory.ts`), and a store's own address lasts its few minutes. An anonymous link (an open course, read by anyone)
 * is never handed out, nor served, for an entry a person must sign in to.
 *
 * ── HOW THE BYTES GO ───────────────────────────────────────────────────────
 * From this server with byte ranges (a range past the end is a 416 that says
 * the size), or, from an S3 store, by a presigned address minutes long
 * ({@link MEDIA_PRESIGN_SECONDS}): every request for the link is checked and
 * answered with a fresh one, so a player that asks again after a pause gets
 * an address that works. The kinds that open inline are listed on purpose
 * (`private-file.ts`): a film, a recording, captions, a picture, a PDF. A
 * guest's file that is none of those, and any file the malware scanner could
 * not answer for, goes as bytes to save.
 *
 * ── A FILM ON A VIDEO SERVICE ──────────────────────────────────────────────
 * A media column may hold a `vid_` id instead of a file (`video-provider@1`,
 * `video/service.ts`): a film kept by a streaming service. The link is asked
 * for the same way and through the same gate; the film's own record is
 * compared as a file's is. What comes back is the service's HLS address with
 * a token this server signs itself (no call to the service per view), for
 * the film's length and half an hour and never past the session's end, or
 * the film's state while it is being made (`processing`) or could not be.
 * The token names the person by a keyed hash only. "Sign out everywhere"
 * tells the service to refuse that person's tokens made before it.
 */
import { createHash } from 'node:crypto';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { filesRepo, MAIL_FILE_KIND, mediaPositionsRepo, SHIPPING_LABEL_FILE_KIND, type MetaDb, type StoredFile } from '@adminium/meta';
import { z } from 'zod';

import type { VideoAsset } from '@adminium/meta';

import type { DurationCache } from '../../files/media-duration.js';
import { readRange, unsatisfiedRange } from '../../files/range.js';
import type { FileStore } from '../../files/store.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import type { RateDecision, PublicRateLimiter } from '../../public-api/limiter.js';
import { mediaTokenEnd, readMediaToken, signMediaToken, MEDIA_TOKEN_MAX_LENGTH } from '../../public-api/media-token.js';
import { privateFileHeaders } from '../../public-api/private-file.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import type { CompiledResource } from '../../public-api/scope.js';
import { readByAnyone } from '../../public-api/visible-with.js';
import { staysHere } from '../../special/outside.js';
import type { VideoService } from '../../video/service.js';
import { publicErrorReply, type PublicErrorCode } from './schema.js';

/** How long a presigned address to a store lasts: minutes, and handed out again on every request. */
export const MEDIA_PRESIGN_SECONDS = 300;
/** The most places one save keeps. */
export const MEDIA_POSITIONS_PER_SAVE = 20;
/** The longest film a place is kept for, in seconds (a day). */
export const MEDIA_SECONDS_MAX = 86_400;

/** A signed media link's file, as the row it was read through names it. */
export interface MediaFileOf {
  kind?: 'file';
  file: StoredFile;
  /** A mail's file: shown (`preview`) or handed out as bytes to save (`download`); undefined for any other. */
  mail: 'preview' | 'download' | undefined;
  resource: CompiledResource;
  /** The file's own record of its row, as compared. */
  entityTable: string;
  entityId: string;
}

/** A film on a video service a media column names, its own record compared as a file's is. */
export interface MediaVideoOf {
  kind: 'video';
  video: VideoAsset;
  resource: CompiledResource;
  entityTable: string;
  entityId: string;
}

export interface MediaRouteDeps {
  meta: MetaDb;
  storage: FileStore | undefined;
  /** The key links are signed under (`mediaKey`). */
  signingKey: Buffer;
  durations: DurationCache;
  limiter: PublicRateLimiter;
  /** The public gate: off switch, origin, flood guard, key, session, class limit. */
  gate: (request: FastifyRequest, reply: FastifyReply, limit: 'public-read' | 'public-write') => Promise<{ key: ResolvedKey; session: PublicSessionContext | null } | null>;
  /**
   * The file a column of a row names, read through the entry's whole scope as
   * `GET /public/files` reads it; null for every refusal (the caller answers
   * the one 404); `replied` when the reply was already sent (an unknown ref).
   */
  fileOf: (request: FastifyRequest, reply: FastifyReply, ok: { key: ResolvedKey; session: PublicSessionContext | null }, ref: string, rowId: string, column: string) => Promise<MediaFileOf | MediaVideoOf | null | 'replied'>;
  /** The video service, when the operator set one (`ADMINIUM_VIDEO_*`); a `vid_` value plays nothing without it. */
  video?: VideoService | undefined;
  /** A key by its id, as `resolve` answers for its token, without the parts of its app switched off. */
  keyById: (keyId: string) => Promise<ResolvedKey | null>;
  /**
   * What the gate asks of that key on every request (its app on, a kiosk's staff sign-in, its switch) and of the
   * request's surface (coming soon, but for the owner's preview): null when the film may play, else the refusal.
   */
  keyRefusal: (request: FastifyRequest, key: ResolvedKey) => Promise<{ status: number; code: PublicErrorCode; message: string; params?: Record<string, unknown> } | null>;
  /**
   * The session still open on that key and still its person's, as the gate asks it of every request (its surface's
   * audience too, for the entry the film is in); kept alive by a film that plays (a link's and an account's slide).
   */
  sessionAlive: (request: FastifyRequest, sessionId: string, key: ResolvedKey, resource: CompiledResource) => Promise<PublicSessionContext | null>;
  /**
   * The files a column of a row names now, read through the entry as this session (or, with none, as anyone) reads
   * it: empty for a row it may not read any more. Asked of every piece a link plays.
   */
  namedNow: (request: FastifyRequest, ok: { key: ResolvedKey; session: PublicSessionContext | null }, at: { ref: string; rowId: string; column: string }) => Promise<readonly string[]>;
  /** How a mail's file is served: `preview`, `download`, or null while no row has it. */
  mailFileServed?: ((fileId: string) => Promise<'preview' | 'download' | null>) | undefined;
  /** The most seats a live key names as a classroom at this address. */
  seatsAt: (ip: string) => number | null;
  applyCors: (request: FastifyRequest, reply: FastifyReply) => boolean;
  isEnabled: () => Promise<boolean>;
  admit: (reply: FastifyReply, decision: RateDecision) => boolean;
  fail: (reply: FastifyReply, status: number, code: PublicErrorCode, message: string, params?: Record<string, unknown>) => FastifyReply;
  preflight: (request: FastifyRequest, reply: FastifyReply) => Promise<null>;
  /** This reply carries a person's rows: never kept. */
  personal: (request: FastifyRequest) => void;
  now?: () => number;
}

const mediaParams = z.object({
  ref: z.string().min(1).max(64),
  rowId: z.string().min(1).max(200),
  column: z.string().min(1).max(128),
});
/** The link, as the rest of the path: a token is longer than a route's parameter may be (`maxParamLength`). */
const tokenParams = z.object({ '*': z.string().min(1).max(MEDIA_TOKEN_MAX_LENGTH) });

const fileLink = z.object({
  kind: z.literal('file'),
  /** Where the player reads it, on this API's origin: `/public/media/<token>`. */
  path: z.string(),
  /** When the link stops: the film's length and half an hour, never past the session. */
  expiresAt: z.number(),
  mime: z.string(),
  sizeBytes: z.number(),
  /** The film's length in ms, when its own index says it; null otherwise. */
  durationMs: z.number().nullable(),
});

/** A film on a video service: its HLS address and picture once ready, else only its state. */
const providerLink = z.object({
  kind: z.literal('provider'),
  /** `ready`; `processing` while the service makes it (ask again in a while); `errored` when it could not. */
  state: z.enum(['ready', 'processing', 'errored']),
  provider: z.string(),
  /** The HLS master playlist, on the service's origin, with the token in its path; null unless ready. */
  hlsUrl: z.string().nullable(),
  /** The film's picture, by the same token; null unless ready. */
  thumbnailUrl: z.string().nullable(),
  /** WebVTT of small pictures for the time bar, by the same token (a 404 for a film with none); null unless ready. */
  storyboardUrl: z.string().nullable(),
  /** When the token stops: ask again before, and set the new address at the second reached. Null unless ready. */
  expiresAt: z.number().nullable(),
  durationMs: z.number().nullable(),
});

export const mediaLinkReply = z.object({ data: z.discriminatedUnion('kind', [fileLink, providerLink]) });

const place = z
  .object({
    ref: z.string().min(1).max(64),
    rowId: z.string().min(1).max(200),
    column: z.string().min(1).max(128),
  })
  .strict();

export const mediaPositionsBody = z
  .object({
    positions: z
      .array(
        place.extend({
          seconds: z.number().min(0).max(MEDIA_SECONDS_MAX),
          durationSeconds: z.number().min(0).max(MEDIA_SECONDS_MAX).nullable().optional(),
        }),
      )
      .min(1)
      .max(MEDIA_POSITIONS_PER_SAVE),
  })
  .strict();

export const mediaPositionsQuery = z.object({
  ref: z.string().min(1).max(64),
  /** Row ids, comma-separated: at most a hundred. */
  rowIds: z.string().min(1).max(20_000),
});

export const mediaPositionsReply = z.object({
  data: z.object({ positions: z.array(z.object({ ref: z.string(), rowId: z.string(), column: z.string(), seconds: z.number(), durationSeconds: z.number().nullable(), updatedAt: z.number() })) }),
});

/**
 * Whether an entry asks anything of its reader: its media links are a
 * session's, never anyone's. A row a code unlocks counts too: an anonymous
 * link would play without the code, and on after the code changed.
 */
export function gatedEntry(resource: Pick<CompiledResource, 'claim' | 'visibleWith' | 'holds' | 'sessionOnly' | 'unlockBy'>): boolean {
  return !readByAnyone(resource);
}

/** The person a session's places are kept under: a hash of the row its claim names, never an address. */
export function mediaPersonOf(session: PublicSessionContext): string {
  const grant = session.grant as { ref?: unknown; column?: unknown; value?: unknown };
  return createHash('sha256')
    .update(JSON.stringify([grant.ref ?? null, grant.column ?? null, grant.value === undefined ? null : String(grant.value)]))
    .digest('hex');
}

export function registerMedia(app: FastifyInstance, deps: MediaRouteDeps): void {
  const files = filesRepo(deps.meta);
  const positions = mediaPositionsRepo(deps.meta);
  const now = deps.now ?? Date.now;
  const none = (reply: FastifyReply) => deps.fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');

  /* ---------------------------------------------------- a link for a film */
  app.options('/public/media/:ref/:rowId/:column', { schema: { hide: true } }, deps.preflight);
  app.post(
    '/public/media/:ref/:rowId/:column',
    { config: { rateLimitBucket: 'public' }, schema: { params: mediaParams, response: { 200: mediaLinkReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
    async (request, reply) => {
      const { ref, rowId, column } = request.params as z.infer<typeof mediaParams>;
      const ok = await deps.gate(request, reply, 'public-read');
      if (ok === null) return reply;
      const found = await deps.fileOf(request, reply, ok, ref, rowId, column);
      if (found === 'replied') return reply;
      if (found === null || !(found.resource.media ?? []).includes(column)) return none(reply);
      // A course a person signs in to plays for a session only: no anonymous link for it, whatever the scope read.
      if (ok.session === null && gatedEntry(found.resource)) return none(reply);
      if (found.kind === 'video') {
        if (deps.video === undefined) return none(reply);
        // A film of a table marked special since plays by no address of the service's.
        if (await staysHere(deps.meta, [{ connectionId: found.video.connectionId, table: found.video.entityTable }])) return none(reply);
        const at = now();
        const durationMs = found.video.durationMs;
        // The film's length and the slack, never past the session's own end: the service cannot ask after the session.
        const end = Math.min(mediaTokenEnd(at, durationMs), ok.session?.expiresAt ?? Number.POSITIVE_INFINITY);
        // A session with no stated end, or an anonymous link: the person is the link's key and row, hashed.
        const person = ok.session === null ? `anonymous:${ok.key.keyId}` : mediaPersonOf(ok.session);
        let played;
        try {
          played = await deps.video.playback(found.video, person, Math.max(1, Math.floor((end - at) / 1000)));
        } catch (error) {
          request.log.warn({ err: error }, 'the video service gave no signing key');
          return deps.fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The resource is unavailable.');
        }
        if (played.state === 'gone') return none(reply);
        if (ok.session !== null) deps.personal(request);
        return reply.send({
          data:
            played.state === 'ready'
              ? { kind: 'provider', state: 'ready', provider: found.video.provider, hlsUrl: played.hlsUrl, thumbnailUrl: played.thumbnailUrl, storyboardUrl: played.storyboardUrl, expiresAt: end, durationMs }
              : { kind: 'provider', state: played.state, provider: found.video.provider, hlsUrl: null, thumbnailUrl: null, storyboardUrl: null, expiresAt: null, durationMs },
        });
      }
      if (deps.storage === undefined) return none(reply);
      const storage = deps.storage;
      const durationMs = await deps.durations.of(found.file, (range) => storage.open(found.file, range));
      const expiresAt = mediaTokenEnd(now(), durationMs);
      const token = signMediaToken(deps.signingKey, {
        keyId: ok.key.keyId,
        sessionId: ok.session?.id ?? null,
        ref,
        rowId,
        column,
        fileId: found.file.id,
        entityTable: found.entityTable,
        entityId: found.entityId,
        expiresAt,
      });
      if (ok.session !== null) deps.personal(request);
      return reply.send({ data: { kind: 'file', path: `/public/media/${token}`, expiresAt, mime: found.file.mime, sizeBytes: found.file.sizeBytes, durationMs } });
    },
  );

  /* ------------------------------------------------- the film, by its link */
  app.options('/public/media/*', { schema: { hide: true } }, deps.preflight);
  app.route({
    method: ['GET', 'HEAD'],
    url: '/public/media/*',
    config: { rateLimitBucket: 'public-media' },
    schema: { params: tokenParams, response: { 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 410: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
    handler: async (request, reply) => {
      // A <track> asks with CORS (its page's origin listed for the API); a <video> or an <audio> with none.
      deps.applyCors(request, reply);
      if (!(await deps.isEnabled())) return deps.fail(reply, 503, 'PUBLIC_API_DISABLED', 'The public API is turned off for this instance.');
      if (!deps.admit(reply, deps.limiter.hitMedia(request.ip, deps.seatsAt(request.ip)))) return reply;
      const read = readMediaToken(deps.signingKey, (request.params as z.infer<typeof tokenParams>)['*'], now());
      if (!read.ok) {
        return read.reason === 'expired' ? deps.fail(reply, 410, 'PUBLIC_MEDIA_EXPIRED', 'This link has ended. Ask for a new one.') : none(reply);
      }
      const claim = read.claim;
      const key = await deps.keyById(claim.keyId);
      if (key === null) return deps.fail(reply, 410, 'PUBLIC_MEDIA_EXPIRED', 'This link has ended. Ask for a new one.');
      // A link is a pass the key's gate let through once; each piece asks again what that gate asks of the key.
      const refused = await deps.keyRefusal(request, key);
      if (refused !== null) return deps.fail(reply, refused.status, refused.code, refused.message, refused.params);
      // The entry as the key reads it now: still there, still playing that column.
      const resource = key.scope.byRef.get(claim.ref);
      if (resource === undefined || !(resource.media ?? []).includes(claim.column)) return none(reply);
      let session: PublicSessionContext | null = null;
      if (claim.sessionId === null) {
        // An anonymous link, of an entry anyone could read when it was made: refused once a person must sign in to it.
        if (gatedEntry(resource)) return none(reply);
      } else {
        session = await deps.sessionAlive(request, claim.sessionId, key, resource);
        if (session === null) return deps.fail(reply, 401, 'PUBLIC_MEDIA_SESSION_ENDED', 'This session has ended. Sign in again.');
      }
      // The row, asked again as the entry reads it for them now: a link never reaches further than its holder does.
      if (!(await deps.namedNow(request, { key, session }, claim)).includes(claim.fileId)) return none(reply);
      const file = await files.findById(claim.fileId);
      if (
        file === null ||
        file.kind === SHIPPING_LABEL_FILE_KIND ||
        file.deletedAt !== null ||
        file.entityConnectionId !== key.connectionId ||
        file.attachedAt === null ||
        // The row the link was made for, compared as the file's own record kept it then.
        file.entityTable !== claim.entityTable ||
        file.entityId !== claim.entityId ||
        deps.storage === undefined
      ) {
        return none(reply);
      }
      // Its table marked special since the link was signed: it plays no further.
      if (await staysHere(deps.meta, [{ connectionId: file.entityConnectionId, table: file.entityTable }])) return none(reply);
      const mail = file.kind === MAIL_FILE_KIND ? ((await deps.mailFileServed?.(file.id)) ?? null) : undefined;
      if (mail === null) return none(reply);
      const headers = privateFileHeaders(file, { download: mail === 'download' });
      const shared = {
        'accept-ranges': 'bytes',
        // A page on the app's own host plays it, another origin from this API's.
        'cross-origin-resource-policy': 'cross-origin',
        // A person's film is kept by no cache; an open course's by the browser only, revalidated.
        'cache-control': claim.sessionId === null ? 'private, max-age=0, must-revalidate' : 'private, no-store',
      };

      // An S3 store: a fresh address minutes long, for this request; the player follows it. Never for captions:
      // a <track> reads with CORS, which a bucket answers only when its owner set it up, and they are small.
      const presigned =
        deps.storage.presign === undefined || file.mime.startsWith('text/')
          ? null
          : await deps.storage
              .presign(file, { expiresInSeconds: MEDIA_PRESIGN_SECONDS, contentType: headers['content-type'] ?? file.mime, contentDisposition: headers['content-disposition'] ?? 'attachment' })
              .catch(() => null);
      if (presigned !== null) {
        return (reply as FastifyReply).code(302).headers({ location: presigned.url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'cross-origin' }).send();
      }

      const ask = readRange(request.headers.range, file.sizeBytes);
      if (ask.kind === 'unsatisfiable') {
        return (reply as FastifyReply).code(416).headers({ 'content-range': unsatisfiedRange(file.sizeBytes), ...shared }).send();
      }
      reply.headers({ ...headers, ...shared });
      if (request.method === 'HEAD') return reply.send();
      let opened;
      try {
        opened = await deps.storage.open(file, ask.kind === 'part' ? { start: ask.start, end: ask.end } : undefined);
      } catch {
        return none(reply);
      }
      reply.header('content-length', String(opened.sizeBytes));
      if (opened.contentRange !== undefined) (reply as FastifyReply).code(206).header('content-range', opened.contentRange);
      return reply.send(opened.stream as unknown as never);
    },
  });

  /* ------------------------------------------- where a person stopped */
  app.options('/public/media/positions', { schema: { hide: true } }, deps.preflight);
  app.put(
    '/public/media/positions',
    { config: { rateLimitBucket: 'public' }, schema: { body: mediaPositionsBody, response: { 200: z.object({ data: z.object({ saved: z.number() }) }), 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-write');
      if (ok === null) return reply;
      // No session, no person to keep a place for: the answer absence gets.
      if (ok.session === null) return none(reply);
      const body = request.body as z.infer<typeof mediaPositionsBody>;
      // Only a column an entry of this key plays: a place is kept for nothing else.
      for (const one of body.positions) {
        if (!(ok.key.scope.byRef.get(one.ref)?.media ?? []).includes(one.column)) return none(reply);
      }
      const at = now();
      await positions.save(
        ok.key.keyId,
        mediaPersonOf(ok.session),
        body.positions.map((one) => ({ ref: one.ref, rowId: one.rowId, column: one.column, seconds: Math.floor(one.seconds), durationSeconds: one.durationSeconds === undefined || one.durationSeconds === null ? null : Math.floor(one.durationSeconds), updatedAt: at })),
      );
      deps.personal(request);
      return reply.send({ data: { saved: body.positions.length } });
    },
  );

  app.get(
    '/public/media/positions',
    { config: { rateLimitBucket: 'public' }, schema: { querystring: mediaPositionsQuery, response: { 200: mediaPositionsReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-read');
      if (ok === null) return reply;
      // No session, no places: the answer an empty list gets.
      if (ok.session === null) return reply.send({ data: { positions: [] } });
      const query = request.query as z.infer<typeof mediaPositionsQuery>;
      if ((ok.key.scope.byRef.get(query.ref)?.media ?? []).length === 0) return none(reply);
      const rowIds = [...new Set(query.rowIds.split(',').filter((id) => id.length > 0 && id.length <= 200))];
      if (rowIds.length > 100) return deps.fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'Ask for at most a hundred rows at once.', { max: 100 });
      const found = await positions.list(ok.key.keyId, mediaPersonOf(ok.session), query.ref, rowIds);
      deps.personal(request);
      return reply.send({ data: { positions: found } });
    },
  );
}
