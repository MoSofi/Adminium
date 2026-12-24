// SPDX-License-Identifier: MIT
/**
 * Files left behind, on the Record keeping page (`files/left/look.ts` says
 * which they are).
 *
 *   GET  /privacy/records/files-left               how many, how large, the oldest, a page of them, and what could not be read
 *   POST /privacy/records/files-left/look          look again, in the background
 *   POST /privacy/records/files-left/delete        delete what the last look found, each asked about once more
 *   GET  /privacy/records/files-left/:id/picture   a logo or a page's picture, to look at; an upload is read by its own route
 *
 * A Super Admin's alone, signed in: a file's name may be a person's, and a
 * deletion cannot be undone. A file kept with a record of a read-logged table
 * is written to the read log first, on the list as at its picture: what it and
 * its record are called says something of that record.
 */
import { filesRepo, leftFilesRepo, usersRepo, LEFT_IN_THE_WAY, LEFT_LOOK_STATES, LEFT_UNREAD_KINDS, type EnqueueJobInput, type LeftFile, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../errors.js';
import { logOpens } from '../../crud/read-log-door.js';
import { FileNotFoundError } from '../../files/drivers/driver.js';
import { askForDeletion, askForLook } from '../../files/left/jobs.js';
import { loggedOpensOf } from '../../files/read-limited.js';
import type { FileStore } from '../../files/store.js';

const PAGE = 50;
/** What a browser shows and cannot run. */
const SHOWN: ReadonlySet<string> = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const OWN_ROUTE: ReadonlySet<string> = new Set(['branding', 'landing']);

const reply = z.object({
  data: z.object({
    look: z.string().nullable(),
    state: z.enum([...LEFT_LOOK_STATES, 'never']),
    /** When the last look ended. */
    at: z.number().nullable(),
    files: z.number(),
    bytes: z.number(),
    oldest: z.number().nullable(),
    /** Something could not be read (`unread` says what), so nothing is listed. */
    stopped: z.boolean(),
    unread: z.array(z.object({ kind: z.enum(LEFT_UNREAD_KINDS), database: z.string().nullable(), table: z.string().nullable() })),
    /** The last deletion of what this look found. */
    gone: z.object({ at: z.number(), files: z.number(), bytes: z.number(), kept: z.number() }).nullable(),
    list: z.array(z.object({ id: z.string(), name: z.string(), mime: z.string(), bytes: z.number(), at: z.number(), picture: z.string().nullable(),
        /** The record it was attached to, where that is known. */
        record: z.object({ database: z.string(), table: z.string(), label: z.string() }).nullable(),
      })),
    next: z.string().nullable(),
  }),
});

const pictureOf = (file: LeftFile): string | null =>
  !SHOWN.has(file.mime) ? null : file.kind === 'upload' ? `/api/v1/files/${file.id}/content?inline=true` : OWN_ROUTE.has(file.kind) ? `/api/v1/privacy/records/files-left/${file.id}/picture` : null;

export interface FilesLeftDeps {
  meta: MetaDb;
  storage: FileStore;
  connections: () => Promise<readonly { id: string; name: string }[]>;
}

export function registerFilesLeft(instance: FastifyInstance, deps: FilesLeftDeps): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  const { meta } = deps;
  const repo = leftFilesRepo(meta);
  const enqueue = (job: EnqueueJobInput) => app.jobs.enqueue(job);

  const superAdmin = async (request: FastifyRequest): Promise<void> => {
    if (request.apiKeyPrincipal != null) throw new ForbiddenError('Record keeping is used by a signed-in person, not an API key.', 'FORBIDDEN');
    if (!(await app.rbac.resolve(request)).superAdmin) throw new ForbiddenError('Only a Super Admin may look at files left behind.', 'FORBIDDEN', { reason: 'SUPER_ADMIN' });
  };
  const guard = [app.requireAuth, superAdmin];

  app.get(
    '/privacy/records/files-left',
    { preHandler: guard, config: { audit: auditExempt('reading which files are left behind changes nothing') }, schema: { querystring: z.object({ after: z.string().max(64).optional() }), response: { 200: reply } } },
    async (request) => {
      const look = await repo.latest();
      if (look === null) return { data: { look: null, state: 'never' as const, at: null, files: 0, bytes: 0, oldest: null, stopped: false, unread: [], gone: null, list: [], next: null } };
      const totals = await repo.totals(look.id);
      const page = await repo.page(look.id, request.query.after ?? null, PAGE + 1);
      const names = new Map((await deps.connections()).map((one) => [one.id, one.name]));
      const recordOf = ({ record }: LeftFile) => {
        const database = record === null ? undefined : names.get(record.connectionId);
        return record === null || database === undefined ? null : { database, table: record.table.slice(record.table.lastIndexOf('.') + 1), label: record.label };
      };
      const shown = page.slice(0, PAGE);
      await logOpens(meta, request, await loggedOpensOf(meta, shown, 'list'));
      const list = shown.map((file) => ({ id: file.id, name: file.filename, mime: file.mime, bytes: file.sizeBytes, at: file.createdAt, picture: pictureOf(file), record: recordOf(file) }));
      return {
        data: {
          look: look.id,
          state: look.state,
          at: look.finishedAt,
          ...totals,
          stopped: look.unread.some((one) => LEFT_IN_THE_WAY.has(one.kind)),
          unread: look.unread,
          gone: look.goneAt === null ? null : { at: look.goneAt, files: look.goneFiles, bytes: look.goneBytes, kept: look.keptFiles },
          list,
          next: page.length > PAGE ? list.at(-1)!.id : null,
        },
      };
    },
  );

  app.post(
    '/privacy/records/files-left/look',
    { preHandler: guard, config: { audit: auditExempt('looking for files left behind changes nothing') }, schema: { response: { 202: z.object({ data: z.object({ begun: z.boolean() }) }) } } },
    async (_request, response) => response.status(202).send({ data: { begun: await askForLook({ meta }, enqueue, app.rbac.now()) } }),
  );

  app.post(
    '/privacy/records/files-left/delete',
    { preHandler: guard, config: { audit: auditExempt('the job writes one line once the files went, with who asked and how many') }, schema: { body: z.object({ look: z.string().min(1).max(64) }).strict(), response: { 202: z.object({ data: z.object({ begun: z.literal(true) }) }) } } },
    async (request, response) => {
      const id = (request as unknown as { user?: { id?: string } }).user?.id;
      if (id === undefined) throw new UnauthorizedError();
      const user = await usersRepo(meta).findById(id);
      if (!(await askForDeletion({ meta }, enqueue, request.body.look, { id, label: user?.name ?? user?.email ?? id }, app.rbac.now()))) {
        throw new ConflictError('The list has changed since you opened it. Look at it again.', 'CONFLICT');
      }
      return response.status(202).send({ data: { begun: true as const } });
    },
  );

  app.get(
    '/privacy/records/files-left/:id/picture',
    { preHandler: guard, config: { audit: auditExempt('looking at a picture changes nothing') }, schema: { params: z.object({ id: z.string().max(64) }) } },
    async (request, response) => {
      const missing = (): NotFoundError => new NotFoundError(`File ${request.params.id} not found.`);
      const file = await filesRepo(meta).findById(request.params.id);
      if (file === null || file.deletedAt !== null || !OWN_ROUTE.has(file.kind) || !SHOWN.has(file.mime) || !(await repo.lists(file.id))) throw missing();
      await logOpens(meta, request, await loggedOpensOf(meta, [file], 'file'));
      const opened = await deps.storage.open(file).catch((error: unknown) => {
        if (error instanceof FileNotFoundError) throw missing();
        throw error;
      });
      return response.header('content-type', file.mime).header('content-disposition', 'inline').header('x-content-type-options', 'nosniff').header('content-security-policy', 'sandbox').header('cache-control', 'no-store').send(opened.stream);
    },
  );
}
