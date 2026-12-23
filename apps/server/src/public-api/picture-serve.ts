// SPDX-License-Identifier: MIT
/**
 * A row's picture, once a door has decided a visitor may see it: the checks
 * on the file itself and the serving, shared by the public API's pictures
 * (`routes/public/pictures.ts`) and a site's (`routes/sites-door/media.ts`),
 * so both answer by the very same rules.
 *
 *  - The file must be live, on the row's own connection, attached to that
 *    very row (a column made to name another row's file shows nothing), a
 *    PNG, JPEG, WebP or GIF by what its bytes were found to be, and small.
 *  - A browser that has it already is answered 304 before anything is opened,
 *    from the tag in memory or the head of the cleaned copy (the caller's
 *    count runs between the two, as `beforeOpen`).
 *  - A cleaned copy is streamed; a picture never cleaned is cleaned now
 *    (bounded: two at once, one per address), kept, and sent. A picture AI
 *    made is kept and sent with the "made with AI" mark written in.
 */
import type { StoredFile } from '@adminium/meta';
import { MAIL_FILE_KIND, SHIPPING_LABEL_FILE_KIND } from '@adminium/meta';
import type { FastifyReply, FastifyRequest } from 'fastify';

import type { FileStore } from '../files/store.js';
import { isPictureMime, matchesTag, pictureHeaders as publicHeaders, PICTURE_MAX_BYTES, readCapped, type PictureCache, type PictureMime } from './picture.js';
import type { PictureStore } from './picture-store.js';

/**
 * Whether a file is one a row's picture may show: live, attached to exactly
 * this row, a picture by its bytes. Never a file that came with a received
 * mail: a stranger's file is not shown to every visitor.
 */
export function pictureFileFits(file: StoredFile | null, at: { connectionId: string; tableId: string; entityId: string }): file is StoredFile {
  return (
    file !== null &&
    file.kind !== SHIPPING_LABEL_FILE_KIND &&
    file.kind !== MAIL_FILE_KIND &&
    file.deletedAt === null &&
    file.entityConnectionId === at.connectionId &&
    file.entityTable === at.tableId &&
    file.entityId === at.entityId &&
    isPictureMime(file.mime)
  );
}

export interface PictureServe {
  storage: FileStore | undefined;
  kept: PictureStore | null;
  cache: PictureCache;
}

export interface PictureAnswers {
  none: () => FastifyReply | Promise<FastifyReply>;
  /** No place came free to clean it in time. */
  busy: () => FastifyReply | Promise<FastifyReply>;
  /** Counted once the browser is known not to have it; a reply refuses it. */
  beforeOpen?: () => FastifyReply | null;
  /** How it is sent, where not to everybody (`memberPictureHeaders`). */
  headers?: typeof publicHeaders;
}

/** Send a fitting file's cleaned picture, or the answer that says why not. */
export async function sendPictureFile(request: FastifyRequest, reply: FastifyReply, file: StoredFile, column: string, serve: PictureServe, answers: PictureAnswers): Promise<FastifyReply> {
  if (file.sizeBytes > PICTURE_MAX_BYTES) {
    // Saved before its column was held to the public size (or through a door that is not a person's): said in the log, never to the visitor.
    request.log.info({ fileId: file.id, sizeBytes: file.sizeBytes, maxBytes: PICTURE_MAX_BYTES }, 'a picture too large for the public was not served');
    return answers.none();
  }
  const { storage, kept, cache } = serve;
  const pictureHeaders = answers.headers ?? publicHeaders;
  if (storage === undefined || kept === null) return answers.none();

  // Seen already by this browser: said so before the count, and before the picture is opened.
  let stored = null;
  let tag = cache.tagOf(file.id);
  if (tag === undefined) {
    stored = await kept.head(file).catch(() => null);
    if (stored !== null) {
      tag = stored.etag;
      cache.remember(file.id, tag);
    }
  }
  if (tag !== undefined && matchesTag(request.headers['if-none-match'], tag)) {
    reply.headers(pictureHeaders({ mime: file.mime as PictureMime, etag: tag }, column));
    return reply.code(304).send();
  }
  const refused = answers.beforeOpen?.() ?? null;
  if (refused !== null) return refused;

  // Cleaned before: streamed from its copy beside the file.
  stored ??= await kept.head(file).catch(() => null);
  const streamed = stored === null ? null : await kept.open(file, stored).catch(() => null);
  if (stored !== null && streamed !== null) {
    reply.headers(pictureHeaders(stored, column, streamed.length));
    return reply.send(streamed.stream);
  }

  // Never cleaned (or its copy does not read back): cleaned now, kept, and served.
  let picture;
  try {
    picture = await cache.clean(file.id, request.ip, async () => {
      const opened = await storage.open(file);
      return { bytes: await readCapped(opened.stream, PICTURE_MAX_BYTES), mime: file.mime, made: file.made };
    });
  } catch (error) {
    request.log.info({ fileId: file.id, reason: error instanceof Error ? error.message : String(error) }, 'a picture was not served');
    return answers.none();
  }
  if (picture === null) return answers.busy();
  try {
    await kept.save(file, picture);
  } catch (error) {
    // Served all the same; the next visitor cleans it again and tries once more to keep it.
    request.log.warn({ fileId: file.id, err: error }, 'a cleaned picture could not be kept');
  }
  if (matchesTag(request.headers['if-none-match'], picture.etag)) {
    reply.headers(pictureHeaders(picture, column));
    return reply.code(304).send();
  }
  reply.headers(pictureHeaders(picture, column, picture.bytes.length));
  return reply.send(picture.bytes);
}
