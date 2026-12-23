// SPDX-License-Identifier: MIT
/**
 * PICTURES ONLY SIGNED-IN PEOPLE SEE (an entry's `pictures`, read at level
 * `verified`): a member's photo in a post, shown by an ordinary `<img>`.
 *
 *     POST /public/picture-links/:ref          links for the pictures of up to 100 rows
 *     GET  /public/member-pictures/:token      one picture; `?size=small` for a list
 *
 * An `<img>` sends no key and no session, so the page asks for links first,
 * with both, through the entry's whole scope, as it reads the rows. A row the
 * reader may not see is not in the answer, and nothing says it was asked for.
 *
 * A link is no permission. Each time it is used, all of this is asked again:
 * the link's own signature and end (`picture-token.ts`), the key and its app,
 * the session still open and still that person's, the entry still showing that
 * column, the ROW still readable by that session through the entry (its
 * filters, its claim, its parent, what the person holds), and the file still
 * the one the row names. So a link kept after a membership ended, after a post
 * was hidden, or after signing out shows nothing at the next look (the row's
 * answer is shared for two seconds, `brief-memory.ts`).
 *
 * A link handed on works only as a picture in a page of the app: a browser
 * says what it loads and from where (`Sec-Fetch-*`), and one opened by itself
 * or put on another website is refused.
 *
 * Every refusal of a link is the one 404.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { filesRepo, type MetaDb, type StoredFile } from '@adminium/meta';
import { createHash } from 'node:crypto';
import { z } from 'zod';

import { VisitorMap } from '../../demo/per-visitor.js';
import { carriesMadeMark, markMade } from '../../files/made-mark.js';
import type { FileStore } from '../../files/store.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import type { PublicRateLimiter, RateDecision } from '../../public-api/limiter.js';
import { cleanPicture, createPictureCache, isPictureMime, matchesTag, memberPictureHeaders, PICTURE_MAX_BYTES, readCapped } from '../../public-api/picture.js';
import { pictureFileFits, sendPictureFile } from '../../public-api/picture-serve.js';
import { createPictureStore, SMALL_PIPELINE } from '../../public-api/picture-store.js';
import { pictureLinkEnd, readPictureToken, signPictureToken, PICTURE_TOKEN_MAX_LENGTH } from '../../public-api/picture-token.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import type { CompiledResource } from '../../public-api/scope.js';
import { makeSmall, worthSmall } from '../../public-api/small-picture.js';
import { readByAnyone } from '../../public-api/visible-with.js';
import { staysHere } from '../../special/outside.js';
import type { MediaRouteDeps } from './media.js';
import { publicErrorReply, type PublicErrorCode } from './schema.js';

/** The most rows, and the most pictures, one asking gives links for. */
export const PICTURE_LINK_ROWS = 100;
export const PICTURE_LINKS_MAX = 200;

/** How often a picture that takes too long to make small is tried, and how long is waited before the next time (twice as long after the second). */
export const SLOW_TRIES = 3;
export const SLOW_WAIT_MS = 10 * 60_000;

/** One row an entry gave this reader: its key as they asked for it, where its files belong, and the files its column names. */
export interface PicturedRow {
  asked: string;
  tableId: string;
  entityId: string;
  files: readonly string[];
}

export interface MemberPictureDeps extends Pick<MediaRouteDeps, 'meta' | 'storage' | 'keyById' | 'keyRefusal' | 'sessionAlive' | 'namedNow' | 'isEnabled' | 'admit' | 'fail' | 'preflight' | 'personal' | 'now'> {
  meta: MetaDb;
  storage: FileStore | undefined;
  signingKey: Buffer;
  limiter: PublicRateLimiter;
  /** The public gate, counted in this door's own bucket of the entry: links spend nothing of what reading the list may. */
  gate: (request: FastifyRequest, reply: FastifyReply, ref: string) => Promise<{ key: ResolvedKey; session: PublicSessionContext | null } | null>;
  /** The rows of these keys this reader may read now, in the order asked; `replied` when the entry itself was refused. */
  rowsOf: (request: FastifyRequest, reply: FastifyReply, ok: { key: ResolvedKey; session: PublicSessionContext | null }, ref: string, column: string, ids: readonly string[]) => Promise<readonly PicturedRow[] | 'replied'>;
  /** Whether a file is still that row's own, by the file's record of it. */
  belongs: (file: StoredFile, key: ResolvedKey, resource: CompiledResource, rowId: string) => Promise<boolean>;
  /** Whether a page of this address may show a picture of this API. */
  pageAllowed: (origin: string) => boolean;
}

/** Whether an entry shows this column as a picture to signed-in people, and to nobody else. */
export function memberPicture(resource: CompiledResource | undefined, column: string): resource is CompiledResource {
  return (
    resource !== undefined &&
    resource.kind === 'records' &&
    resource.actions.has('read') &&
    (resource.pictures ?? []).includes(column) &&
    resource.expose.includes(column) &&
    resource.level === 'verified' &&
    !readByAnyone(resource)
  );
}

/** A picture in a page that may show it, as far as the browser says; one that says nothing is taken at its link. */
function shownInAPage(request: FastifyRequest, pageAllowed: (origin: string) => boolean): boolean {
  const { 'sec-fetch-dest': dest, 'sec-fetch-site': site, referer } = request.headers;
  if (dest !== undefined && dest !== 'image') return false;
  if (site === undefined || site === 'same-origin') return true;
  if (site === 'none' || typeof referer !== 'string') return false;
  try {
    return pageAllowed(new URL(referer).origin);
  } catch {
    return false;
  }
}

const linksParams = z.object({ ref: z.string().min(1).max(64) });
export const pictureLinksBody = z
  .object({
    column: z.string().min(1).max(128),
    ids: z.array(z.union([z.string().min(1).max(200), z.number()])).min(1).max(PICTURE_LINK_ROWS),
  })
  .strict();
export const pictureLinksReply = z.object({
  data: z.array(
    z.object({
      /** The row, as it was asked for. */
      id: z.string(),
      /** Which picture of the row: 0 for a column of one. */
      n: z.number(),
      /** Where the picture is, on this API's origin; and small, for a list. */
      url: z.string(),
      small: z.string(),
      expiresAt: z.number(),
    }),
  ),
});
const tokenParams = z.object({ '*': z.string().min(1).max(PICTURE_TOKEN_MAX_LENGTH) });
const pictureQuery = z.object({ size: z.literal('small').optional() });

export function registerMemberPictures(app: FastifyInstance, deps: MemberPictureDeps): void {
  const files = filesRepo(deps.meta);
  const now = deps.now ?? (() => Date.now());
  const cache = createPictureCache();
  const there = async (fileId: string) => (await files.findById(fileId)) !== null;
  const kept = deps.storage === undefined ? null : createPictureStore(deps.storage, 'served', there);
  const keptSmall = deps.storage === undefined ? null : createPictureStore(deps.storage, 'small', there);
  // By file, each visitor's own in a public demo: a copy keeps its small pictures in a folder of its own.
  /** Pictures found to have no small one: shown as they are, without being unpacked again. */
  const noSmall = new VisitorMap<string, true>();
  /** Pictures that took too long, how often, and until when none is made: one slow moment of the server is not for good, and one hard picture is not tried for ever. */
  const slow = new VisitorMap<string, { tries: number; until: number }>();
  const making = new VisitorMap<string, Promise<boolean>>();
  const none = (reply: FastifyReply) => deps.fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');

  /** Make a file's small copy and keep it: false when it has none, or none yet. */
  const smallMade = async (file: StoredFile, address: string): Promise<boolean> => {
    if (deps.storage === undefined || kept === null || keptSmall === null || file.sizeBytes > PICTURE_MAX_BYTES) return false;
    // From the picture as it is served: the copy kept beside the file, else cleaned now and kept.
    const head = await kept.head(file).catch(() => null);
    const streamed = head === null ? null : await kept.open(file, head).catch(() => null);
    let bytes: Buffer;
    if (streamed !== null) bytes = await readCapped(streamed.stream, PICTURE_MAX_BYTES * 2);
    else {
      const storage = deps.storage;
      const picture = await cache.clean(file.id, address, async () => ({ bytes: await readCapped((await storage.open(file)).stream, PICTURE_MAX_BYTES), mime: file.mime, made: file.made }));
      if (picture === null) return false;
      await kept.save(file, picture);
      bytes = picture.bytes;
    }
    const source = cleanPicture(bytes, file.mime);
    const made = worthSmall(source) ? await makeSmall(source.bytes, source.mime) : { kind: 'none' as const };
    if (made.kind === 'busy') return false;
    if (made.kind === 'slow') {
      const tries = (slow.get(file.id)?.tries ?? 0) + 1;
      if (tries < SLOW_TRIES) {
        if (slow.size >= 10_000) slow.clear();
        slow.set(file.id, { tries, until: now() + tries * SLOW_WAIT_MS });
        return false;
      }
    }
    if (made.kind === 'none' || made.kind === 'slow') {
      slow.delete(file.id);
      if (noSmall.size >= 10_000) noSmall.clear();
      noSmall.set(file.id, true);
      return false;
    }
    // A picture AI made says so in every copy of it.
    const marked = file.made !== null && carriesMadeMark({ made: file.made, mime: 'image/webp' }) ? markMade(made.bytes, 'image/webp', file.made) : made.bytes;
    await keptSmall.save(file, { mime: 'image/webp', bytes: marked, etag: `"${SMALL_PIPELINE}-${createHash('sha256').update(marked).digest('hex')}"` });
    return true;
  };

  /** Send the small copy, made first when there is none; null when the picture is to be shown as it is. */
  const sendSmall = async (request: FastifyRequest, reply: FastifyReply, file: StoredFile, column: string): Promise<FastifyReply | null> => {
    if (keptSmall === null || noSmall.has(file.id) || (slow.get(file.id)?.until ?? 0) > now()) return null;
    try {
      let head = await keptSmall.head(file);
      if (head === null) {
        const begun = making.get(file.id) ?? smallMade(file, request.ip).finally(() => making.delete(file.id));
        making.set(file.id, begun);
        if (!(await begun)) return null;
        head = await keptSmall.head(file);
      }
      if (head === null) return null;
      if (matchesTag(request.headers['if-none-match'], head.etag)) return await reply.headers(memberPictureHeaders(head, column)).code(304).send();
      const opened = await keptSmall.open(file, head);
      if (opened === null) return null;
      return await reply.headers(memberPictureHeaders(head, column, opened.length)).send(opened.stream);
    } catch (error) {
      request.log.info({ fileId: file.id, reason: error instanceof Error ? error.message : String(error) }, 'a small picture was not made');
      return null;
    }
  };

  /* ---------------------------------------------------- links for a page's pictures */
  app.options('/public/picture-links/:ref', { schema: { hide: true } }, deps.preflight);
  app.post(
    '/public/picture-links/:ref',
    {
      config: { rateLimitBucket: 'public' },
      schema: { params: linksParams, body: pictureLinksBody, response: { 200: pictureLinksReply, 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } },
    },
    async (request, reply) => {
      const { ref } = request.params as z.infer<typeof linksParams>;
      const { column, ids } = request.body as z.infer<typeof pictureLinksBody>;
      const ok = await deps.gate(request, reply, ref);
      if (ok === null) return reply;
      if (ok.session === null || !memberPicture(ok.key.scope.byRef.get(ref), column)) return none(reply);
      const session = ok.session;
      const rows = await deps.rowsOf(request, reply, ok, ref, column, [...new Set(ids.map(String))]);
      if (rows === 'replied') return reply;
      // Files of a table marked special leave by no link.
      if (rows.length > 0 && (await staysHere(deps.meta, [{ connectionId: ok.key.connectionId, table: rows[0]!.tableId }]))) return none(reply);
      const expiresAt = pictureLinkEnd(now());
      const data: z.infer<typeof pictureLinksReply>['data'] = [];
      for (const row of rows) {
        for (const [n, fileId] of row.files.entries()) {
          if (data.length >= PICTURE_LINKS_MAX) break;
          if (!pictureFileFits(await files.findById(fileId), { connectionId: ok.key.connectionId, tableId: row.tableId, entityId: row.entityId })) continue;
          const url = `/api/v1/public/member-pictures/${signPictureToken(deps.signingKey, { keyId: ok.key.keyId, sessionId: session.id, ref, rowId: row.asked, column, fileId, expiresAt })}`;
          data.push({ id: row.asked, n, url, small: `${url}?size=small`, expiresAt });
        }
      }
      deps.personal(request);
      return reply.send({ data });
    },
  );

  /* ---------------------------------------------------- one picture, by its link */
  app.options('/public/member-pictures/*', { schema: { hide: true } }, deps.preflight);
  app.get(
    '/public/member-pictures/*',
    { config: { rateLimitBucket: 'public-picture' }, schema: { params: tokenParams, querystring: pictureQuery, response: { 404: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply } } },
    async (request, reply) => {
      const refused = (decision: RateDecision) => {
        reply.header('Retry-After', String(decision.retryAfterSeconds));
        return deps.fail(reply, 429, 'PUBLIC_RATE_LIMITED' satisfies PublicErrorCode, 'Too many requests.');
      };
      // Whatever is answered, a refusal too, is this moment's: a browser asks again.
      reply.header('cache-control', 'private, no-cache');
      if (!(await deps.isEnabled())) return deps.fail(reply, 503, 'PUBLIC_API_DISABLED', 'The public API is turned off for this instance.');
      const counted = deps.limiter.hitPicture(request.ip);
      if (!counted.allowed) return refused(counted);
      const claim = readPictureToken(deps.signingKey, (request.params as z.infer<typeof tokenParams>)['*'], now());
      if (claim === null || !shownInAPage(request, deps.pageAllowed)) return none(reply);
      const key = await deps.keyById(claim.keyId);
      if (key === null) return none(reply);
      const shut = await deps.keyRefusal(request, key);
      if (shut !== null) return deps.fail(reply, shut.status, shut.code, shut.message, shut.params);
      const resource = key.scope.byRef.get(claim.ref);
      if (!memberPicture(resource, claim.column)) return none(reply);
      const session = await deps.sessionAlive(request, claim.sessionId, key, resource);
      if (session === null || session.level !== 'verified') return none(reply);
      if (!(await deps.namedNow(request, { key, session }, claim)).includes(claim.fileId)) return none(reply);
      const file = await files.findById(claim.fileId);
      // The link was made for a file of that very row; the file's own record says whose it is now.
      if (file === null || !isPictureMime(file.mime) || !(await deps.belongs(file, key, resource, claim.rowId))) return none(reply);
      if (await staysHere(deps.meta, [{ connectionId: key.connectionId, table: resource.table }])) return none(reply);
      if ((request.query as z.infer<typeof pictureQuery>).size === 'small') {
        const sent = await sendSmall(request, reply, file, claim.column);
        if (sent !== null) return sent;
      }
      return sendPictureFile(request, reply, file, claim.column, { storage: deps.storage, kept, cache }, {
        headers: memberPictureHeaders,
        none: () => none(reply),
        busy: () => {
          reply.header('Retry-After', '1');
          return deps.fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'Busy; try again in a moment.');
        },
      });
    },
  );
}
