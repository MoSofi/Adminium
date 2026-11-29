// SPDX-License-Identifier: AGPL-3.0-only
/**
 * BRINGING PEOPLE IN FROM A FILE, AT THE APP'S PEOPLE DOOR.
 *
 * - `POST /apps/:key/people/import`: an uploaded file (`POST /imports/upload`)
 *   and how its headers map to the app's tables (`"<header>": "<table>.<column>"`).
 *   The mapping is checked, the whole file is read once (pass 1), and the
 *   import is kept in `adminium_imports`, its `tableName` the person table and
 *   the install it follows in `options.people`.
 * - `GET /apps/:key/people/import/:id/preview`: what running it would do with
 *   each line, judged again as the importer's roles stand now: the parts each
 *   new person gets a row of (`parts`: every part, filled or empty, and a
 *   dated part's first date), the rows each new person needs made
 *   (`willCreate`), and the lines that change a person already there
 *   (`needsUpdate`). It writes nothing.
 * - `POST /apps/:key/people/import/:id/run`: judged again, then the
 *   `people-import-run` job (`people-accounts/import-run.ts`) writes it, as its
 *   requester stands when it runs.
 *
 * All ask `people:<grantKey>:manage` of the install, the read of its table of
 * people, the read of every table a cell looks a row up in, and `create` on
 * every table a line writes; and each table's own create limits and read
 * limits on the columns the file brings, as any import does
 * (`people-accounts/import-open.ts`). An import is its requester's alone. A people import is never run or
 * previewed by the plain import routes, which would read it as one table.
 */
import { importsRepo, manifestsRepo, type DataImport, type EnqueueJobInput, type Job, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { ConflictError, NotFoundError } from '../../errors.js';
import type { FileStore } from '../../files/store.js';
import type { PeopleDoor } from '../../people-accounts/guard.js';
import { openPeopleImport, peopleFileText, peopleShapeFor, type OpenedPeopleImport } from '../../people-accounts/import-open.js';
import { storedMappingOf } from '../../people-accounts/import-plan.js';
import { PEOPLE_IMPORT_RUN_JOB } from '../../people-accounts/import-run.js';
import type { PeopleDeps, PersonTable } from '../../people-accounts/service.js';
import { doorKey, peopleDoorFor } from './door.js';

export interface PeopleImportDeps extends PeopleDeps {
  manager: Pick<ConnectionManager, 'data' | 'mustFind'>;
  storage: FileStore;
  /** `jobs.enqueue` in compose. */
  enqueue: (input: EnqueueJobInput) => Promise<Job>;
}

const doorParams = z.object({ key: doorKey });
const importParams = z.object({ key: doorKey, id: z.string().min(1).max(64) });

const createBody = z
  .object({
    fileId: z.string().min(1).max(64),
    /** Each header of the file to `<table>.<column>`, or null to leave it out. */
    mapping: z.record(z.string().min(1).max(200), z.string().min(3).max(200).nullable()).refine((one) => Object.keys(one).length <= 200, 'at most 200 headers'),
  })
  .strict();

const counts = z.object({ new: z.number(), here: z.number(), refused: z.number(), waiting: z.number() });
const createReply = z.object({ id: z.string(), report: z.object({ total: z.number(), counts }) });
const previewReply = z.object({
  total: z.number(),
  counts,
  lines: z.array(
    z.object({
      line: z.number(),
      outcome: z.enum(['new', 'here', 'refused', 'waiting']),
      reason: z.string().optional(),
      column: z.string().optional(),
      detail: z.string().optional(),
      lines: z.array(z.number()).optional(),
      waitingOn: z.number().optional(),
      key: z.string().optional(),
      row: z.string().optional(),
      manager: z.union([z.object({ line: z.number() }), z.object({ row: z.string() })]).optional(),
      changesManager: z.literal(true).optional(),
      /** A new line's rows below the person: every part, `filled` when the line gives a cell of it, and a dated part's first date (`from`). */
      parts: z.array(z.object({ table: z.string(), filled: z.boolean(), from: z.string().optional() })).optional(),
    }),
  ),
  /** The rows the run would make in each table a cell looks a row up in, by name: every department and position, with the department a new position joins. */
  willCreate: z.record(z.string(), z.array(z.object({ name: z.string(), within: z.string().optional() }))),
  /** The lines that set or change the manager of a person already there: each needs the importer's update of that row. */
  needsUpdate: z.array(z.number()),
});
const runReply = z.object({ jobId: z.string() });

export function peopleImportRoutes(deps: PeopleImportDeps): FastifyPluginAsyncZod {
  return async (app) => {
    const meta: MetaDb = deps.meta;
    const manifests = manifestsRepo(meta, { encrypt: (value) => value, decrypt: (value) => value });
    const imports = importsRepo(meta);
    const actorOf = (request: FastifyRequest): string => (request.user as { id: string }).id;

    /** The whole file read and judged, as the importer's roles stand now. */
    async function judge(request: FastifyRequest, door: PeopleDoor, person: PersonTable, fileId: string, asked: Readonly<Record<string, string | null>>): Promise<OpenedPeopleImport> {
      const shape = await peopleShapeFor(meta, deps.manager, door, person);
      const text = await peopleFileText(meta, deps.storage, fileId, actorOf(request));
      return openPeopleImport({ meta, person, shape, door, permissions: await app.rbac.resolve(request), text, mapping: asked });
    }

    /** The requester's own import, at the door of the install it follows, still waiting to run. */
    async function readyImport(request: FastifyRequest, door: PeopleDoor, id: string): Promise<DataImport> {
      const row = await imports.findById(id);
      if (row === null || row.requestedBy !== actorOf(request) || row.options.people?.installId !== door.install.row.id) throw new NotFoundError(`Import ${id} not found.`);
      if (row.status !== 'ready') throw new ConflictError(`Import is ${row.status}.`, 'CONFLICT', { status: row.status });
      return row;
    }

    const reportOf = ({ result }: OpenedPeopleImport) => ({ total: result.total, counts: result.counts });

    app.post(
      '/apps/:key/people/import',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door', audit: audited('rbac') },
        schema: { params: doorParams, body: createBody, response: { 201: createReply } },
      },
      async (request, reply) => {
        const { door, person } = await peopleDoorFor(deps, manifests, request, request.params.key);
        const opened = await judge(request, door, person, request.body.fileId, request.body.mapping);
        const row = await imports.create({
          connectionId: person.connectionId,
          tableName: person.table.id,
          requestedBy: actorOf(request),
          fileId: request.body.fileId,
          mapping: opened.mapping.stored,
          options: { mode: 'insert', people: { installId: door.install.row.id } },
        });
        await imports.markReady(row.id, { total: opened.result.total });
        await app.rbac.audit(request, {
          category: 'data',
          action: 'people.import.create',
          connectionId: person.connectionId,
          changes: { after: { importId: row.id, install: door.install.row.id, table: person.table.id, ...reportOf(opened) } },
        });
        return reply.status(201).send({ id: row.id, report: reportOf(opened) });
      },
    );

    app.get(
      '/apps/:key/people/import/:id/preview',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door' },
        schema: { params: importParams, response: { 200: previewReply } },
      },
      async (request) => {
        const { door, person } = await peopleDoorFor(deps, manifests, request, request.params.key);
        const row = await readyImport(request, door, request.params.id);
        const opened = await judge(request, door, person, row.fileId, storedMappingOf(row));
        const partsOf = (line: number) => {
          const plan = opened.two.plans.get(line);
          if (plan === undefined) return undefined;
          return plan.parts.map((table) => ({ table, filled: plan.filled.includes(table), ...(plan.firstFrom.has(table) ? { from: plan.firstFrom.get(table)! } : {}) }));
        };
        const lines = opened.result.lines.map(({ message: _message, ...line }) => {
          const parts = line.outcome === 'new' ? partsOf(line.line) : undefined;
          return parts === undefined ? line : { ...line, parts };
        });
        return { ...reportOf(opened), lines, willCreate: opened.two.willCreate, needsUpdate: opened.needsUpdate };
      },
    );

    app.post(
      '/apps/:key/people/import/:id/run',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door', audit: audited('rbac') },
        schema: { params: importParams, response: { 202: runReply } },
      },
      async (request, reply) => {
        const { door, person } = await peopleDoorFor(deps, manifests, request, request.params.key);
        const row = await readyImport(request, door, request.params.id);
        // Judged again now: a grant taken away since the preview refuses the run whole, before anything is queued.
        const opened = await judge(request, door, person, row.fileId, storedMappingOf(row));
        const job = await deps.enqueue({ kind: PEOPLE_IMPORT_RUN_JOB, payload: { importId: row.id, userId: actorOf(request) }, dedupeKey: `${PEOPLE_IMPORT_RUN_JOB}:${row.id}`, maxAttempts: 1 });
        await app.rbac.audit(request, {
          category: 'data',
          action: 'people.import.run',
          connectionId: person.connectionId,
          changes: { after: { importId: row.id, jobId: job.id, ...reportOf(opened) } },
        });
        return reply.status(202).send({ jobId: job.id });
      },
    );
  };
}
